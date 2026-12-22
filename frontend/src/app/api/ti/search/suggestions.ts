import { fetchSharedIncidentFeed } from '@/utils/dwm/sharedIncidentFeed'
import { normalizeIncidentFeed } from '@/app/incidentFeed'
import { relatedSearches, type Vulnerability } from '@/utils/ti/relatedSearches'

// Share public source snapshots across queries. Never send a user's search terms to NVD.
function snapshot<T>(load: () => Promise<T[]>, ttl: number) {
    let rows: T[] = []
    let expires = 0
    let pending: Promise<T[]> | undefined
    return () => {
        if (Date.now() < expires) return Promise.resolve(rows)
        return pending ??= load().then(next => {
            rows = next
            expires = Date.now() + ttl
            return rows
        }).catch(() => {
            expires = Date.now() + 60_000
            return rows
        }).finally(() => { pending = undefined })
    }
}

const incidents = snapshot(async () => {
    const response = await fetchSharedIncidentFeed(new URLSearchParams({ limit: '250' }))
    if (!response.ok) throw new Error('Incident feed unavailable')
    return normalizeIncidentFeed(await response.json()).items.map(({ actor, company }) => ({ actor, company }))
}, 10 * 60_000)

type NvdEntry = { cve: {
    id: string; published: string; vulnStatus: string
    descriptions: { lang: string; value: string }[]
    metrics?: Record<string, { cvssData?: { baseScore?: number } }[]>
} }

const vulnerabilities = snapshot(async () => {
    const end = Date.now()
    const url = new URL('https://services.nvd.nist.gov/rest/json/cves/2.0')
    url.searchParams.set('pubStartDate', new Date(end - 14 * 86400000).toISOString())
    url.searchParams.set('pubEndDate', new Date(end).toISOString())
    const entries: Vulnerability[] = []
    const signal = AbortSignal.timeout(10000)
    for (const severity of ['CRITICAL', 'HIGH']) {
        url.searchParams.set('cvssV3Severity', severity)
        const response = await fetch(url, { signal, cache: 'no-store' })
        if (!response.ok) continue
        const data: { vulnerabilities: NvdEntry[]; totalResults: number } = await response.json()
        for (const { cve } of data.vulnerabilities) {
            if (cve.vulnStatus === 'Rejected') continue
            const scores = Object.values(cve.metrics ?? {}).flat().map(metric => metric.cvssData?.baseScore ?? 0)
            entries.push({
                id: cve.id, score: Math.max(0, ...scores),
                description: cve.descriptions.find(row => row.lang === 'en')?.value.slice(0, 1000) ?? '',
                published: Date.parse(cve.published.replace(/Z?$/, 'Z')),
            })
        }
    }
    if (!entries.length) throw new Error('CVE feed unavailable')
    return entries
}, 60 * 60_000)

export async function searchSuggestions(query: string) {
    const [names, cves] = await Promise.all([incidents(), vulnerabilities()])
    return Response.json(relatedSearches(query, names, cves), { headers: { 'cache-control': 'no-store' } })
}
