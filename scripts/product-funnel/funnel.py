"""Offline Hanasand request volumes. No visitor IDs or outbound requests."""
import argparse
import json
import sys
from collections import Counter
from datetime import datetime

ROUTES = {
    "/getting-started": "onboarding", "/intelligence": "public_claims",
    "/": "home", "/pricing": "pricing", "/demo": "demo",
    "/dashboard": "dashboard", "/automation": "automation", "/findings": "findings",
    "/developers": "developers", "/executive-reports": "reports", "/ti": "intelligence",
    "/scanner": "scanner", "/sandbox": "sandbox", "/ai": "ai", "/vms": "vms",
    "/trust": "trust", "/organizations": "organizations", "/download": "download",
}
PAIRS = (
    ("home", "demo"), ("home", "pricing"), ("demo", "automation"),
    ("findings", "reports"), ("developers", "organizations"),
)
MINIMUM = 5


def instant(value):
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.utcoffset() is None:
        raise ValueError()
    return parsed


def read_rows(stream):
    # Accept a single legacyRecords page, an array of rows or one event per line.
    first = stream.readline()
    if not first.strip():
        raise ValueError()
    try:
        data = json.loads(first)
    except ValueError:
        data = json.loads(first + stream.read())
        yield from unpack(data)
        return
    yield from unpack(data)
    for line in stream:
        if line.strip():
            yield from unpack(json.loads(line))


def unpack(data):
    if isinstance(data, dict):
        data = data.get("result", [data])
    if not isinstance(data, list):
        raise ValueError()
    return data


def aggregate(rows, start=None, end=None):
    if start and end and start >= end:
        raise ValueError()
    counts = Counter()
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError()
        if row["domain"] != "hanasand.com" or row["method"] != "GET":
            continue
        status = row["status"]
        if type(status) is not int:
            raise ValueError()
        if not 200 <= status < 300:
            continue
        if start or end:
            stamp = instant(row.get("timestamp") or row.get("created_at"))
            if (start and stamp < start) or (end and stamp >= end):
                continue
        path = row["path"].split("?", 1)[0].split("#", 1)[0]
        if path in ROUTES:
            counts[ROUTES[path]] += 1

    visible = {key: counts[key] if counts[key] >= MINIMUM else None for key in ROUTES.values()}
    ratios = {
        f"{target}_per_100_{source}": round(100 * counts[target] / counts[source], 2)
        if visible[source] and visible[target] else None
        for source, target in PAIRS
    }
    return {
        "measure": "Successful GET requests only. Ratios are not user conversions.",
        "minimum_requests": MINIMUM,
        "start_inclusive": start.isoformat() if start else None,
        "end_exclusive": end.isoformat() if end else None,
        "requests": visible,
        "volume_ratios": ratios,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+")
    parser.add_argument("--start")
    parser.add_argument("--end")
    args = parser.parse_args()

    def events():
        for path in args.files:
            with open(path, encoding="utf-8") as stream:
                yield from read_rows(stream)

    try:
        report = aggregate(events(), instant(args.start) if args.start else None,
                           instant(args.end) if args.end else None)
    except (OSError, ValueError, AttributeError, KeyError, TypeError, OverflowError, RecursionError):
        print("Check input files, record format and time bounds.", file=sys.stderr)
        return 1
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
