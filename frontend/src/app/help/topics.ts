import { tools } from '@/utils/routes/toolCatalog'

type Entry = [question: string, answer: string, guide: string, ...steps: string[]]

const entries: Record<string, Entry> = {
    ai: [
        'How do I get a useful code review?',
        'Give Hanasand AI the change, the expected behavior and a failing example. Include only the code it needs.',
        'Review a change with AI',
        'Paste the relevant diff without credentials or customer data.',
        'Ask which inputs could break the change and request a test for each.',
        'Run the suggested tests in your workspace and compare the results.',
    ],
    workspace: [
        'Should I start in Workspace or Repositories?',
        'Use Workspace to work together on files or notes. Start in Repositories to inspect code already in Git.',
        'Prepare a shared workspace',
        'Open the workspace and add the files or notes your teammate needs.',
        'Remove private values and check who can access the workspace before sharing the link.',
    ],
    repositories: [
        'Why can’t I see a repository?',
        'Check the signed-in account and organization. A workspace link alone does not grant access to a private repository.',
        'Find the change behind a regression',
        'Open the repository and find the last revision that worked.',
        'Compare the changes since then with the affected files. Reproduce the failure in a workspace before editing.',
    ],
    api: [
        'Why does my API key work for events but not search?',
        'New organization keys allow POST /mill. Protected intelligence requests need the exact method and route in ' +
            'the key’s permissions.',
        'Troubleshoot a 401 or 403 response',
        'Select the endpoint in API reference and check its authentication requirements.',
        'Compare X-API-Key and the allowed method and path. For alerts, check the organization that owns the key.',
        'Retry with a permitted request. Keep the request ID for support and leave out the secret.',
    ],
    organizations: [
        'Which organization owns my alerts?',
        'Watchlists, findings and API keys belong to the organization you selected when you created them.',
        'Find a missing team resource',
        'Sign in and check the organization selector.',
        'Switch to the team that created the resource. If it is missing, ask an owner to check your membership.',
    ],
    activity: [
        'Where can I find an earlier AI session?',
        'AI activity lists recent sessions for your account. Open one to review the conversation and its actions.',
        'Resume an investigation',
        'Find the session by the time you worked on it.',
        'Read the last action and its result before repeating a command or changing a file.',
    ],
    resources: [
        'Where can I find a machine or container?',
        'Resource explorer brings together machines, containers, repositories and workspaces you can access.',
        'Locate a deployed service',
        'Search for the service or resource name.',
        'Check the resource type and follow its link. If it is missing, verify your account and access.',
    ],
    workflows: [
        'Which monitoring template should I use?',
        'Choose uptime for unreachable services, deployment events for release changes or error volume for spikes in failures.',
        'Set up a monitoring workflow',
        'Choose the template that matches the symptom.',
        'Select the service and review the trigger and destination before enabling it.',
    ],
    tests: [
        'What does a slow service check tell me?',
        'It measures one request. Compare several checks and the matching logs to tell a brief delay from a recurring problem.',
        'Check website response time',
        'Enter a website or API URL you control.',
        'Record the status code, duration and time. Repeat with the same URL after a fix.',
    ],
    vms: [
        'Why is my virtual machine running but the app is down?',
        'A running VM tells you the machine is on. The application inside it may still be starting or failing.',
        'Check a virtual machine',
        'Select the VM and confirm its state and address.',
        'Check the application endpoint separately. Compare any failure with logs from the same time.',
    ],
    containers: [
        'Why does a container keep restarting?',
        'A startup error or a process exiting can cause repeated restarts. The logs just before the restart are the ' +
            'best place to look.',
        'Trace a container restart',
        'Open the container and note its state and restart time.',
        'Find the first error before that time in Log search. Check whether a deployment happened at the same time.',
    ],
    hosts: [
        'Who can inspect host capacity?',
        'Host information requires administrator access. A VM owner may only see their own machines.',
        'Check a busy host',
        'Choose the host running the affected workload.',
        'Compare available CPU, memory and storage with the workload that slowed down. Check other services on the same host.',
    ],
    logs: [
        'Why is my log search empty?',
        'Check the time range and service first. Multiple filters can exclude the event you need.',
        'Find a request in logs',
        'Start with the service and a short period around the failure.',
        'Search for the request ID. If it is missing, widen the time range and remove one filter at a time.',
    ],
    errors: [
        'How do I tell which error matters first?',
        'Start with the earliest error affecting the failing service. Later timeouts may be a consequence.',
        'Investigate an error spike',
        'Note when the error volume changed and which service reported it.',
        'Open logs around that time and compare with the previous release.',
    ],
    automation: [
        'How is automation different from a service check?',
        'A service check runs once. Automation repeats a check on a schedule.',
        'Schedule a recurring check',
        'Choose a service you own and set the interval.',
        'Verify the destination and review the first scheduled result before relying on notifications.',
    ],
    ti: [
        'What can I search for?',
        'Try a company, domain, threat actor or CVE identifier. Use the exact domain to distinguish companies with similar names.',
        'Check a company mention',
        'Search the domain, then try the company name and common aliases.',
        'Compare the original publication date, source and named organization. Treat unverified claims as leads.',
    ],
    sandbox: [
        'When should I use Browser Sandbox?',
        'Use an isolated browser to inspect an unfamiliar public URL. Keep private links, credentials and personal ' +
            'data out of the session.',
        'Review a suspicious link',
        'Open the public URL in Sandbox without signing in.',
        'Compare the initial domain with the final destination and review redirects in the report.',
    ],
    password: [
        'Does Hanasand receive my password?',
        'The check sends only the first five characters of the SHA-1 hash. Your browser compares the returned records locally.',
        'Check a password hash',
        'Generate the SHA-1 hash locally using the instructions on Password check.',
        'Paste the 40-character hash into the checker. If it matches, replace the password everywhere you reused it.',
    ],
    scanner: [
        'Which assets can I scan?',
        'Only scan assets you own or have explicit permission to test. Check the authorized scope before starting.',
        'Review a scanner report',
        'Confirm the report names the intended asset and environment.',
        'Review each finding with the asset owner. Verify the fix on the same authorized asset.',
    ],
    monitoring: [
        'Does HTTP 202 mean an alert was created?',
        'It confirms receipt of the events. Retention rules can drop events and a successful login may trigger no detection.',
        'Verify event ingestion',
        'Use the event guide in Developer API to send a sample event to a test organization.',
        'Save ingestion_id and compare stored_events with dropped_events. Check the timestamp and organization if ' +
            'records are missing.',
    ],
    watchlists: [
        'How do I avoid alerts for similar company names?',
        'Track the exact domain alongside the company name. Review ambiguous matches before adding shorter aliases.',
        'Monitor a supplier',
        'Choose the organization that should receive alerts.',
        'Add the supplier’s domain and trading name to the watchlist. Review the first matches for unrelated companies.',
    ],
    findings: [
        'Does a finding confirm a breach?',
        'No. A finding records a claim or mention. Check the source and the affected domain before escalating.',
        'Triage an exposure finding',
        'Compare the matched term with the company, domain and date in the source.',
        'Record what you verified and what remains uncertain. Open a case if follow-up is needed.',
    ],
    cases: [
        'When should I open a case?',
        'Use a case when a finding needs follow-up, supporting evidence or a handoff to a teammate.',
        'Hand off a case',
        'Record the affected organization, source and timeline.',
        'Separate confirmed facts from open questions and name who will follow up.',
    ],
    delivery: [
        'Why did I get a finding but no notification?',
        'A match and an alert delivery are separate events. Delivery history shows whether a notification was attempted.',
        'Trace a missing alert',
        'Find the match time and organization, then open delivery history.',
        'Check the destination and last result. If there is no attempt, review the watchlist and delivery configuration.',
    ],
    account: [
        'How do I reset my password?',
        'Start on the sign-in page and use the password reset option for the address tied to your account.',
        'Recover account access',
        'Request a reset from the sign-in page and check your spam folder.',
        'Use the latest reset email. If you still cannot sign in, contact support without sharing the link or code.',
    ],
    billing: [
        'Where can I check my monthly cost?',
        'Pricing shows an estimate in NOK. Use your signed-in subscription for your current plan and usage.',
        'Check a price estimate',
        'Select your package and adjust the quantity of each add-on.',
        'Compare the monthly total with your current subscription before making changes.',
    ],
    download: [
        'Should I install Desktop or the CLI?',
        'Choose Desktop for a graphical app or the CLI to work in a terminal.',
        'Download the right installer',
        'Choose macOS, Windows or Linux and check the architecture of your machine.',
        'Select Desktop or CLI. Compare the downloaded file’s SHA-256 checksum with the one listed for that version.',
    ],
    trust: [
        'Where do I report a security concern?',
        'Use the Trust center to contact support. Follow the email encryption instructions for sensitive details.',
        'Report a security concern',
        'Note the affected page, time and what you observed. Remove tokens and personal data.',
        'Check the email encryption guide before sending sensitive details.',
    ],
}

const extra = [
    { slug: 'account', title: 'Account', href: '/login' }, { slug: 'billing', title: 'Pricing & billing', href: '/pricing' },
    { slug: 'download', title: 'Desktop & CLI', href: '/download' }, { slug: 'trust', title: 'Privacy & trust', href: '/trust' },
].map(item => ({ ...item, area: 'Essentials', access: 'Public' }))

export const products = [...extra, ...tools].filter(tool => entries[tool.slug])
export const topics = products.map(product => {
    const [question, answer, guide, ...steps] = entries[product.slug]
    return { product, question, answer, guide, steps }
})

export const additionalQuestions = [
    ['ti',
        'What is a threat actor?',
        'A person or group behind an attack or a claim. Different sources may use different names for the same group.'],
    ['ti',
        'Can I find older reports?',
        'Search for the company, domain or group. Check the source date as well as the date Hanasand collected the report.'],
    ['ti', 'What does “not disclosed by TA” mean?', 'The threat actor left that detail out of the source. The value is unknown.'],
    ['findings',
        'What does dark web monitoring track?',
        'It looks for company names and domains in sources such as ransomware leak sites. A leak site is where a ' +
            'group posts claims about its victims.'],
    ['findings',
        'How often does the feed refresh?',
        'The feed updates automatically. A report may appear later than its publication date if the source was unavailable.'],
    ['watchlists',
        'Can I monitor a vendor?',
        'Yes. Add the vendor’s domain and trading name. Include subsidiaries only if you want matches for those names too.'],
    ['delivery',
        'Can I send alerts to another tool?',
        'Use a webhook destination and check delivery history after a match. Keep the webhook URL private.'],
    ['cases',
        'What belongs in a case?',
        'Include the source, date, affected domain and what you could verify. Leave incident response decisions to ' +
            'the team responsible for the system.'],
    ['api',
        'Where do I create an API key?',
        'Open Developer API, select API keys and choose your organization. Copy the secret when it appears. You ' +
            'cannot display it again.'],
    ['billing',
        'Where do I see usage for my plan?',
        'Sign in and open Manage subscription. The public pricing calculator only estimates costs.'],
    ['download',
        'How can I verify my download?',
        'Compare the file’s SHA-256 digest with the checksum for your operating system and version. If they differ, ' +
            'do not run the file.'],
] as const

const aliases: Record<string, string> = {
    account: 'login log in sign in forgot password reset locked out',
    tests: 'investigate a slow service latency uptime load testing',
    logs: 'investigate a slow service request id',
    api: 'authentication permissions unauthorized forbidden 401 403 api keys',
    ai: 'verify a code change chat', workspace: 'verify a code change editor sharing',
    findings: 'review a company exposure breach leaked data ransomware',
    download: 'install macos windows linux terminal desktop cli checksum',
    password: 'pwned leaked password data breach',
    billing: 'cost plans subscription usage', vms: 'vm server', trust: 'email encryption privacy security report',
}

export function searchTopics(faq: boolean, query: string, product: string, area: string) {
    const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    const terms = normalize(query).split(' ')
    const rows = [...topics]
    if (faq) {
        for (const [slug, question, answer] of additionalQuestions) {
            const topic = topics.find(row => row.product.slug === slug)
            if (topic) rows.push({ ...topic, question, answer })
        }
    }
    return rows.filter(row => {
        const { title, slug, area: group } = row.product
        if ((product && slug !== product) || (area !== 'All' && area !== group)) return false
        const text = normalize([title, slug, group, row.question, row.answer, row.guide, ...row.steps, aliases[slug]].join(' '))
        return terms.every(term => text.includes(term))
    })
}
