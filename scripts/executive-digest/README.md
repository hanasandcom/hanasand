# Scheduled exposure digest

Run Python 3.11+ on an approved operator host. Configure a separate service environment and private state
directory per organization and recipient. Use a secret manager for credentials. Do not put secrets in cron,
source control or command arguments.

1. Set DIGEST_ORG to the expected organization ID and DIGEST_API_KEY to its key scoped to GET /api/v1/alerts.
   Use a dedicated authorized key and rotate it before expiry.
2. Preview with `python3 digest.py --days 7`. This reads the public organization API without sending mail. Use
   30 for a rolling 30-day report. The digest compares complete UTC days, while the web report rolls up to the
   time of viewing. Vendor terms are absent from the public API. For vendor metrics use the signed-in Download
   metrics flow and the adjacent report-connectors tools.
3. Confirm the authorized recipient and sender. Set DIGEST_TO and DIGEST_FROM to one mailbox each, SMTP_HOST,
   SMTP_USER and SMTP_PASSWORD for authenticated TLS on port 465, and DIGEST_STATE to an existing private
   directory (0700). Keep the directory persistent and exclusive to this organization and recipient.
4. Only after approval, schedule a job using the same protected environment. For example a scheduler with cron
   syntax can run `0 8 * * 1 /usr/bin/python3 /opt/hanasand/scripts/executive-digest/digest.py --days 7
   --send` weekly. Adapt the path and scheduler timezone. Use the first day of the month and --days 30 for a
   monthly run with a fixed 30-day window. No job is installed automatically.

The job stops on scope mismatch, incomplete paging, rate limits or more than 10,000 records. Check the exit
status. A daily reservation per window prevents repeat submissions. If delivery fails after reservation, check
the SMTP logs before manually releasing the corresponding .reserved file. Never automatically retry an
ambiguous submission.

Run offline tests with `python3 -B -m unittest test_digest`.

## Include a public intelligence briefing

Add `--briefing` to preview and scheduled commands above to append aggregate context from the first anonymous
page of the public intelligence feed. The script never passes the organization key to the public feed. The
counts use the same complete UTC interval as the executive digest and first observation dates. The web chart
uses claim dates and a different sample. An outage leaves the organization summary intact and marks public
data unavailable. Replace the existing job instead of adding a second one for the same window and recipient.
Supplier names are limited to the explicitly enabled workspace view on /intelligence and its private download.
