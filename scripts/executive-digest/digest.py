"""One organization's aggregate exposure digest. Read-only until --send."""
import argparse
import http.client
import json
import os
import re
import smtplib
import ssl
import sys
import time
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from pathlib import Path


def get_page(page, key):
    conn = http.client.HTTPSConnection("api.hanasand.com", timeout=25)
    try:
        conn.request("GET", f"/api/v1/alerts?limit=100&page={page}", headers={"X-API-Key": key})
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError("Cannot load alerts")
        return json.loads(response.read(8_000_000))
    finally:
        conn.close()


def collect(org, key):
    seen = set()
    total = None
    for page in range(1, 101):
        if page > 1:
            time.sleep(1)
        result = get_page(page, key)
        info = result["pagination"]
        if not org or result["meta"]["organizationId"] != org or info["page"] != page:
            raise ValueError("Scope mismatch")
        if total is None:
            total = info["total"]
        if info["total"] != total or not isinstance(result["data"], list):
            raise ValueError("Collection changed")
        for row in result["data"]:
            if not row["id"] or row["id"] in seen:
                raise ValueError("Duplicate or missing alert")
            seen.add(row["id"])
            yield row
        if info["nextPage"] is None and len(seen) == total:
            return
        if info["nextPage"] != page + 1 or not result["data"]:
            raise ValueError("Incomplete collection")
    raise ValueError("Page limit exceeded")


def digest(rows, end, days):
    start = end - timedelta(days=days)
    prior = start - timedelta(days=days)
    matches, priority = [0, 0], [0, 0]
    missing = 0
    for row in rows:
        if row["reviewState"] == "false_positive":
            continue
        if not row.get("firstSeenAt"):
            missing += 1
            continue
        first = datetime.fromisoformat(row["firstSeenAt"].replace("Z", "+00:00"))
        if prior <= first < end:
            period = int(first < start)
            matches[period] += 1
            priority[period] += int(row.get("severity") in ("high", "critical"))
    return "\n".join([
        f"Hanasand exposure report · {days} days",
        f"{start:%Y-%m-%d} through {end - timedelta(days=1):%Y-%m-%d} UTC",
        f"New matches · {matches[0]} (previously {matches[1]})",
        f"High or critical · {priority[0]} (previously {priority[1]})",
        f"Compared with the preceding {days} days by first observation.",
        f"Excluded false positives and {missing} undated records.",
        "Matches are source claims. Verify them before escalating.",
        f"https://hanasand.com/executive-reports?days={days}",
    ])


def send(body, env, end, days):
    msg = EmailMessage()
    for field in ("From", "To"):
        address = env["DIGEST_" + field.upper()]
        if not re.fullmatch(r"[\w.+-]+@[\w.-]+", address, re.ASCII):
            raise ValueError("One mailbox required")
        msg[field] = address
    msg["Subject"] = f"Hanasand exposure report · {days} days"
    msg.set_content(body)
    marker = Path(env["DIGEST_STATE"]) / f"{end.date()}-{days}.reserved"
    with smtplib.SMTP_SSL(env["SMTP_HOST"], 465, timeout=25, context=ssl.create_default_context()) as smtp:
        smtp.login(env["SMTP_USER"], env["SMTP_PASSWORD"])
        # Reserve before delivery. An ambiguous SMTP failure needs manual reconciliation.
        marker.touch(mode=0o600, exist_ok=False)
        smtp.send_message(msg)


def public_brief(end, days):
    conn = http.client.HTTPSConnection("api.hanasand.com", timeout=25)
    try:
        conn.request("GET", "/api/v1/feed?page=1")
        response = conn.getresponse()
        if response.status != 200:
            raise ValueError("Feed unavailable")
        rows = json.loads(response.read(8000000))["data"]
    finally:
        conn.close()
    if not isinstance(rows, list) or not rows:
        return "Public feed sample unavailable."
    dated = attributed = 0
    for row in rows:
        if row.get("firstSeenAt"):
            first = datetime.fromisoformat(row["firstSeenAt"].replace("Z", "+00:00"))
            if end - timedelta(days=days) <= first < end:
                dated += 1
                if row.get("actorAttribution"):
                    attributed += 1
    return (f"Public intelligence · latest {len(rows)} records sampled\n"
            f"{dated} first observed during the report window, {attributed} with actor attribution.\n"
            "This sample does not measure global activity. https://hanasand.com/intelligence")


def run(days, deliver, env, briefing=False):
    end = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0)
    text = digest(collect(env["DIGEST_ORG"], env["DIGEST_API_KEY"]), end, days)
    if briefing:
        try:
            context = public_brief(end, days)
        except (ValueError, TypeError, AttributeError, KeyError, OSError, http.client.HTTPException):
            context = "Public feed unavailable. Review https://hanasand.com/intelligence"
        text += "\n\n" + context
    if deliver:
        send(text, env, end, days)
    else:
        print(text)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--days", type=int, choices=(7, 30), required=True)
    parser.add_argument("--send", action="store_true")
    parser.add_argument("--briefing", action="store_true", help="Append an anonymous public feed summary")
    args = parser.parse_args()
    try:
        run(args.days, args.send, os.environ, args.briefing)
    except Exception:
        sys.exit("Digest stopped. Check scope, API availability, configuration and delivery reservations.")
