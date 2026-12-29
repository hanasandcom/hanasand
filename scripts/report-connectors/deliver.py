"""Send a reviewed, aggregate Hanasand report to one approved destination."""
import argparse
import base64
import http.client
import json
import os
import re
import sys
from datetime import datetime, timezone
from urllib.parse import urlsplit

LABELS = ("New matches", "High or critical", "Distinct vendors")
TARGETS = ("slack", "teams", "jira", "github", "splunk")


def validate(data):
    start, end = data["start"], data["end"]
    if any(type(n) is not int or not 0 <= n <= 253402300799000 for n in (start, end)):
        raise ValueError()
    if end - start not in (7 * 86400000, 30 * 86400000):
        raise ValueError()
    rows = data["metrics"]
    if not isinstance(rows, list) or len(rows) != len(LABELS):
        raise ValueError()
    # Only emit known labels, counts and timestamps. Never forward the input object.
    metrics = []
    for label, row in zip(LABELS, rows):
        if row["label"] != label or any(
            type(row[k]) is not int or not 0 <= row[k] <= 2**53 - 1 for k in ("now", "before")
        ):
            raise ValueError()
        metrics.append(dict(label=label, now=row["now"], before=row["before"]))
    return dict(start=start, end=end, metrics=metrics)


def payload(target, report, env):
    def utc(key):
        return datetime.fromtimestamp(report[key] / 1000, timezone.utc).strftime("%Y-%m-%d %H:%M")

    title = f"Hanasand exposure report · {utc('start')} to {utc('end')} UTC"
    lines = [f"{m['label']} · {m['now']} (previously {m['before']})" for m in report["metrics"]]
    lines.append("Matches are source claims. Verify them before escalating.")
    body = "\n".join(lines)
    if target == "slack":
        return {"text": title + "\n" + body}
    if target == "teams":
        return {"type": "message", "attachments": [{
            "contentType": "application/vnd.microsoft.card.adaptive",
            "content": {"type": "AdaptiveCard", "version": "1.2", "body": [
                {"type": "TextBlock", "text": line, "wrap": True} for line in [title, *lines]
            ]},
        }]}
    if target == "github":
        return {"title": title, "body": "\n\n".join(lines)}
    if target == "jira":
        return {"fields": {
            "project": {"key": env["JIRA_PROJECT"]}, "issuetype": {"name": "Task"},
            "summary": title, "description": {"type": "doc", "version": 1, "content": [
                {"type": "paragraph", "content": [{"type": "text", "text": line}]} for line in lines
            ]},
        }}
    if target == "splunk":
        return {"event": report, "sourcetype": "hanasand:exposure"}
    raise ValueError()


def destination(target, env):
    headers = {"Content-Type": "application/json", "User-Agent": "Hanasand-report/1"}
    if target == "github":
        repo = env["GITHUB_REPOSITORY"]
        if not re.fullmatch(r"[\w-]+/[\w.-]+", repo, re.ASCII) or repo.split("/")[1] in (".", ".."):
            raise ValueError()
        url = f"https://api.github.com/repos/{repo}/issues"
        headers["Authorization"] = "Bearer " + env["GITHUB_TOKEN"]
    elif target == "jira":
        site = env["JIRA_SITE"]
        if not re.fullmatch(r"[a-z0-9-]+", site):
            raise ValueError()
        url = f"https://{site}.atlassian.net/rest/api/3/issue"
        credentials = (env["JIRA_EMAIL"] + ":" + env["JIRA_TOKEN"]).encode()
        headers["Authorization"] = "Basic " + base64.b64encode(credentials).decode()
    else:
        url = env[target.upper() + "_URL"]
        if target == "splunk":
            headers["Authorization"] = "Splunk " + env["SPLUNK_TOKEN"]
    parsed = urlsplit(url)
    if parsed.scheme != "https" or not parsed.hostname:
        raise ValueError()
    if parsed.username is not None or parsed.fragment or not parsed.path.startswith("/"):
        raise ValueError()
    if target == "slack" and parsed.hostname != "hooks.slack.com":
        raise ValueError()
    if target == "teams" and not parsed.hostname.endswith((".logic.azure.com", ".environment.api.powerplatform.com")):
        raise ValueError()
    return parsed, headers


def send(target, report, env):
    url, headers = destination(target, env)
    body = json.dumps(payload(target, report, env)).encode()
    connection = http.client.HTTPSConnection(url.hostname, url.port or 443, timeout=15)
    try:
        path = url.path + ("?" + url.query if url.query else "")
        connection.request("POST", path, body, headers)
        response = connection.getresponse()
        if not 200 <= response.status < 300:
            raise ValueError()
        if target == "splunk" and json.loads(response.read(4096))["code"] != 0:
            raise ValueError()
        if target == "slack" and response.read(32).strip() != b"ok":
            raise ValueError()
    finally:
        connection.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("target", choices=TARGETS)
    parser.add_argument("file")
    parser.add_argument("--send", action="store_true", help="Actually POST to the configured destination")
    args = parser.parse_args()
    try:
        with open(args.file, "rb") as stream:
            raw = stream.read(65537)
        if len(raw) > 65536:
            raise ValueError()
        report = validate(json.loads(raw))
        if args.send:
            send(args.target, report, os.environ)
            print("Accepted by", args.target)
        else:
            print(json.dumps(payload(args.target, report, {"JIRA_PROJECT": "PREVIEW"}), indent=2))
    except (OSError, ValueError, TypeError, KeyError, RecursionError, http.client.HTTPException):
        print("Check the metrics file, destination settings and delivery status before retrying.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
