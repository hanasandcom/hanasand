#!/bin/sh
# Non-interactive public checks. Keep the latest day of reports at a ten-minute cadence.
set -eu
umask 077
cd "$(dirname "$0")/../.."
state="${XDG_STATE_HOME:-$HOME/.local/state}/hanasand-journeys"
mkdir -p "$state"
exec 9>"$state/lock"
flock -n 9 || exit 0
result=$(mktemp "$state/result.XXXXXX")
history=$(mktemp "$state/history.XXXXXX")
trap 'rm -f "$result" "$history"' EXIT
status=0
HANASAND_PUBLIC_SMOKE=1 timeout 300 node --test --test-reporter=./scripts/customer-reliability/reporter.mjs \
    frontend/tests/customer-journeys.test.mjs >"$result" 2>/dev/null || status=$?
if ! node -e 'const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")); if(typeof r.ok!=="boolean")process.exit(1)' \
    "$result" 2>/dev/null; then
    printf '{"at":"%s","ok":false,"action":"Inspect the journey runner and network timeout."}\n' "$(date -u +%FT%TZ)" >"$result"
    status=1
fi
if test -f "$state/history.jsonl"; then tail -n 143 "$state/history.jsonl" >"$history"; fi
cat "$result" >>"$history"
mv "$history" "$state/history.jsonl"
mv "$result" "$state/latest.json"
if test "$status" != 0; then
    logger -t hanasand-journeys 'Public checks failed. Inspect the local journey report.'
fi
exit "$status"
