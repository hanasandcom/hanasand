import { summarize } from '@/app/executive-reports/summary'

export const connectors = {
    slack: ['Slack', 'Post to the channel linked to an incoming webhook.', 'SLACK_URL'],
    teams: ['Teams', 'Send an Adaptive Card through an approved Teams workflow.', 'TEAMS_URL'],
    github: ['GitHub', 'Create an issue in a private repository.', 'GITHUB_REPOSITORY, GITHUB_TOKEN'],
    jira: ['Jira Cloud', 'Create a task in a project.', 'JIRA_SITE, JIRA_PROJECT, JIRA_EMAIL, JIRA_TOKEN'],
    splunk: ['Splunk', 'Send an event to a dedicated HTTP Event Collector index.', 'SPLUNK_URL, SPLUNK_TOKEN'],
}

export function reportExport(alerts: Parameters<typeof summarize>[0], now: number, days: 7 | 30) {
    if (!Array.isArray(alerts)) throw new Error('No alert snapshot')
    const { start, end, metrics } = summarize(alerts, now, days)
    return { start, end, metrics: metrics.map(({ label, now, before }) => ({ label, now, before })) }
}
