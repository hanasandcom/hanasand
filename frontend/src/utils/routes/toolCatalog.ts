export const areas = ['Build', 'Run', 'Secure'] as const
export type Area = typeof areas[number]
type Access = 'Public' | 'Account required' | 'System access' | 'Administrator'
function tool(area: Area, slug: string, title: string, href: string, access: Access, description: string,
    example: string, next: string[], prompt: string) {
    return { area, slug, title, href, access, description, example, next, prompt }
}

export const tools = [
    tool('Build', 'ai', 'Hanasand AI', '/ai', 'Public', 'Plan a change, review code or investigate a service.',
        'Ask for a test plan before changing a checkout flow.', ['workspace', 'repositories', 'tests'], 'Help me plan a change and identify which tests to run.'),
    tool('Build', 'workspace', 'Workspace', '/s', 'Public', 'Work together on files, notes and shared reports.',
        'Prepare a monitoring report and share the workspace with a teammate.', ['repositories', 'ai', 'tests'], 'Help me test my workspace changes before release.'),
    tool('Build', 'repositories', 'Repositories', '/repositories', 'Account required', 'Find a repository and review its code.',
        'Review the last change to a service before investigating a regression.', ['workspace', 'ai', 'containers'], 'What should I review in the latest change to this repository?'),
    tool('Build', 'api', 'Developer API', '/developers', 'Public', 'Connect an application with an organization key.',
        'Choose a request that matches the scopes on your key.', ['organizations', 'monitoring', 'automation'], 'Help me choose API scopes for an integration.'),
    tool('Build', 'organizations', 'Organizations', '/organizations', 'Account required', 'Manage members and shared access.',
        'Choose the team that owns a new integration.', ['api', 'watchlists', 'automation'], 'Which permissions does a new team member need?'),
    tool('Run', 'resources', 'Resource explorer', '/resources', 'Account required', 'Find your machines, containers, repositories and workspaces.',
        'Locate a deployed service and follow its resource link to inspect it.', ['containers', 'vms', 'repositories'], 'Help me identify which resources are involved in a service incident.'),
    tool('Build', 'activity', 'AI activity', '/agent-activity', 'Account required', 'Review recent work across AI sessions.',
        'Return to an earlier conversation to review the steps behind a change.', ['ai', 'workspace', 'repositories'], 'Help me review a recent AI-assisted change.'),
    tool('Run', 'workflows', 'Monitoring workflows', '/automation/workflows', 'Account required', 'Start with a template for uptime, deployment events or error volume.',
        'Review the website uptime template and adjust its interval before saving.', ['automation', 'cases', 'tests'], 'Which signals should I watch after a deployment?'),
    tool('Run', 'tests', 'Service checks', '/test', 'Public', 'Check the response of a website or API.',
        'Check an endpoint you own after a release and compare its response time with earlier runs.', ['logs', 'containers', 'automation'], 'Help me interpret response times and failed requests.'),
    tool('Run', 'vms', 'Virtual machines', '/vms', 'Account required', 'Inspect the state of your machines.',
        'Find a stopped machine and check which host runs it.', ['hosts', 'containers', 'logs'], 'What should I check when a virtual machine stops unexpectedly?'),
    tool('Run', 'containers', 'Containers', '/system/containers', 'System access', 'Review deployed services and their state.',
        'Check whether a service is restarting after a deployment.', ['logs', 'hosts', 'repositories'], 'Help me diagnose a restarting container using read-only checks.'),
    tool('Run', 'hosts', 'Hosts', '/system/hosts', 'Administrator', 'Review host capacity and workload placement.',
        'Compare available memory across hosts before provisioning a VM.', ['vms', 'containers', 'logs'], 'How should I compare host capacity for a new workload?'),
    tool('Run', 'logs', 'Log search', '/logs/search', 'System access', 'Filter events to investigate an incident.',
        'Narrow the time window to the minutes around a failed request.', ['errors', 'containers', 'cases'], 'Help me correlate service errors with a recent deployment.'),
    tool('Run', 'errors', 'Log errors', '/logs/errors', 'System access', 'Review errors across services.',
        'Compare recurring errors with the last successful service check.', ['logs', 'tests', 'repositories'], 'Help me group recurring errors by likely cause.'),
    tool('Secure', 'ti', 'Threat Search', '/ti', 'Public', 'Research a company, domain or threat actor.',
        'Look up a company and review the source behind a reported exposure.', ['sandbox', 'watchlists', 'findings'], 'What evidence would corroborate a reported exposure?'),
    tool('Secure', 'sandbox', 'Browser Sandbox', '/sandbox', 'Public', 'Inspect a website in an isolated browser.',
        'Compare the destination of a redirect with the domain you expected.', ['ti', 'cases', 'watchlists'], 'Help me assess a redirect chain and document the evidence.'),
    tool('Secure', 'password', 'Password check', '/pwned', 'Public', 'Check a password against known leaks.',
        'Use a locally computed hash to check for a match.', ['monitoring', 'cases'], 'How do I respond to a password exposure without sharing the password?'),
    tool('Secure', 'scanner', 'Security Scanner', '/scanner', 'Account required', 'Validate controls on assets you are authorized to test.',
        'Compare a warned control with the previous scan before assigning follow-up.', ['findings', 'cases', 'tests'], 'How should I prioritize scan results for remediation?'),
    tool('Secure', 'monitoring', 'Security Monitoring', '/solutions/security-monitoring', 'Public', 'Learn how to send login events for analysis.',
        'Trace a suspicious login from an event to an analyst review.', ['api', 'cases', 'findings'], 'Help me plan a login monitoring integration.'),
    tool('Secure', 'watchlists', 'Watchlists', '/watchlists', 'Account required', 'Track company and domain mentions.',
        'Add a supplier to a shared watchlist and review new matches.', ['findings', 'delivery', 'ti'], 'Which company names and domains should I monitor?'),
    tool('Secure', 'findings', 'Dark Web Monitoring', '/findings', 'Account required', 'Review exposure findings and the sources behind them.',
        'Verify that a reported company matches your organization before opening a case.', ['cases', 'delivery', 'watchlists'], 'Help me verify a finding and identify missing evidence.'),
    tool('Secure', 'cases', 'Cases', '/cases', 'Account required', 'Organize evidence and track investigations.',
        'Record what happened, supporting evidence and the next review step.', ['findings', 'sandbox', 'delivery'], 'Help me draft an incident summary with evidence and unresolved questions.'),
    tool('Secure', 'delivery', 'Alert delivery', '/findings/delivery', 'Account required', 'Check delivery history for alerts.',
        'Verify whether a destination received an alert.', ['findings', 'cases', 'api'], 'Help me troubleshoot an undelivered alert.'),
    tool('Run', 'automation', 'Automation', '/automation', 'Account required', 'Configure recurring checks for services.',
        'Set up a scheduled availability check for your website.', ['tests', 'cases', 'logs'], 'Help me choose a check interval and alert threshold.'),
]

const bySpecificity = [...tools].sort((a, b) => b.href.length - a.href.length)

export function currentTool(path: string) {
    return bySpecificity.find(item => path === item.href || path.startsWith(item.href + '/'))
        ?? tools.find(item => (path === '/logs' || path.startsWith('/logs/')) && item.slug === 'logs')
}

export function relatedTools(item: typeof tools[number]) {
    return tools.filter(candidate => item.next.includes(candidate.slug))
}
