# Application telemetry

The service console exposes owner-only GET and POST requests at `/service-console/:deployment/telemetry`.
Enable, disable and erase requests include the revision from GET. A new policy uses an empty revision.
The owner can stop sampling while retaining seven days of history or erase a policy and all readings.

One worker per eligible API process claims a due policy at most every five seconds. Claims use a five-minute
lease and VM lifecycle locking. Busy VMs, ownership changes, unavailable deployments and capacity limits can leave gaps.
Samples follow the latest private release on the original VM creation time and service name for 30 days.
Only metrics and deployment IDs are persisted. Network values are cumulative Docker counters in decimal MB.
Health probes issue one local HTTP GET with a two-second socket timeout and no redirects.
Charts show sampled HTTP availability and 5xx rates. Missing readings are excluded from both denominators.
A failed connection counts as downtime. No visitor traffic is measured.

## Rollback

1. Set `DISABLE_APPLICATION_TELEMETRY=1` on API and worker processes and restart them using the normal release procedure.
   This stops scheduled checks and new opt-ins. Read access, erasure, manual live readings and retention continue.
2. Verify that no new sample timestamps appear for at least one interval after the last worker restart.
   For a full code rollback, remove the history UI first, then restore the preceding API release.
   Keep the additive tables and account cleanup in place. Older builds without retention need a separate purge
   of expired data and deleted accounts until the current worker resumes.
3. Remove the flag only when checks should resume. Unexpired policies continue without backfill.
   Before permanently retiring the feature, coordinate data removal under the normal retention policy.
