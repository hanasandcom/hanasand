# Product request volumes

Run offline with Python 3.10+ against approved, non-overlapping production
traffic records. Use an access-controlled host. No credentials or network access
are required. Keep exports outside the repository and apply the source retention
policy to inputs and results.

    python3 -B -m unittest -v
    python3 funnel.py --start 2026-01-01T00:00:00Z --end 2026-02-01T00:00:00Z page1.json page2.json

The input matches the result array in api/src/handlers/traffic/legacyRecords.ts.
A JSON object containing that array, a JSON array or newline-delimited JSON rows
are accepted. Minimize the export to these fields before transferring it.

    {"domain":"hanasand.com","method":"GET","status":200,"path":"/demo","timestamp":"2026-01-02T13:00:00Z"}

Optional time bounds use an inclusive start and exclusive end. Include an explicit
UTC offset. The timestamp may also be named created_at. Only exact listed paths
on hanasand.com with a 2xx GET count. The tool removes queries and fragments,
ignores all identity fields and never writes raw records. Null means fewer than
five requests, including zero, or a suppressed input to a ratio. This threshold
does not guarantee anonymity across overlapping reports. Limit access accordingly.

Compare equal-duration windows with the same traffic coverage. A demo_per_100_home
value of 20 means 20 successful demo requests per 100 successful home requests.
The two traffic volumes are independent and the ratio can exceed 100. There are
no session IDs in the source contract. These figures cannot measure unique users,
actual conversions, chronological transitions, abandonment or completed actions.
Bots, prefetching, page refreshes, caching, missing pages and incomplete retention
can distort the counts. API-only exports may have no page views. The script does
not fetch missing pages, deduplicate overlapping inputs or extrapolate from total.
