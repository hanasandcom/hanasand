import { tools } from '@/utils/routes/toolCatalog'

import { buildRun } from './buildRun'
import { securityAndAccount } from './securityAndAccount'

const entries = { ...buildRun, ...securityAndAccount }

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
