# Executive report delivery

Use Python 3.10+ on a trusted operator host. In the authorized workspace open
[Executive reports](https://hanasand.com/executive-reports), choose 7 or 30 days
and download metrics. Check the workspace, time window and destination membership
before sharing. Each delivery contains aggregate counts and UTC boundaries only.
Use one private destination per approved workspace. No web session or Hanasand
API key is needed. Keep downloads, previews and credential files private.

From this directory, preview the payload offline first. The Jira preview uses a placeholder project.

    python3 -B -m unittest -v
    python3 deliver.py slack /secure/approved.json

Only after customer approval, provide the matching environment variables through
a secret manager and append the explicit send flag.

    python3 deliver.py slack /secure/approved.json --send

| Target | Environment variables | Effect |
| --- | --- | --- |
| slack | SLACK_URL | Posts to the channel bound to the [Slack incoming webhook](https://docs.slack.dev/messaging/sending-messages-using-incoming-webhooks/). |
| teams | TEAMS_URL | Submits an Adaptive Card to an HTTPS [Teams workflow](https://learn.microsoft.com/en-us/microsoftteams/platform/webhooks-and-connectors/how-to/connectors-using) configured to accept requests with its signed URL. |
| jira | JIRA_SITE, JIRA_PROJECT, JIRA_EMAIL, JIRA_TOKEN | Creates a Task via [Jira Cloud](https://developer.atlassian.com/cloud/jira/platform/rest/v3/api-group-issues/). Use the site slug, project key, account email and API token with permission to create issues. |
| github | GITHUB_REPOSITORY, GITHUB_TOKEN | Creates a [GitHub issue](https://docs.github.com/en/rest/issues/issues) in owner/repo. Use a fine-grained token with Issues write permission for that private repository only. |
| splunk | SPLUNK_URL, SPLUNK_TOKEN | Posts JSON to a customer-managed Splunk SIEM HTTPS HEC endpoint ending in /services/collector/event with a dedicated index token. |

For scheduled delivery, have a tenant-specific job place each freshly approved
metrics export in a private queue. Run the command with --send from a weekly
timer under a restricted service identity. Serialize runs, take one file out of
the queue before sending and archive successful deliveries. Quarantine failures
for manual review. Every invocation sends once and repeated runs may duplicate
messages or issues. This script does not fetch reports, install timers, retry
or follow redirects. Acceptance by a workflow does not guarantee final delivery.
