import type { TiSearchResponse } from './search'

export function searchView(result: TiSearchResponse) {
    if (result.mode === 'unavailable' || result.status === 'unavailable') return 'unavailable'
    if (result.status === 'searching' || result.status === 'queued') return 'loading'
    if (result.status === 'blocked_unsafe_target' || result.status === 'needs_source_activation'
        || result.status === 'metadata_review') return 'limited'
    if (result.queryKind === 'actor' && result.actorIdentity?.catalogMatched
        && result.actorIdentity.candidates.length && !result.actorIdentity.activityEvidenceAvailable) return 'catalog'
    if (result.recentActivity.length || result.claims?.length || result.incidents?.length
        || result.ttps.length || result.targets.length || result.actorIdentity?.activityEvidenceAvailable
        || result.sources.some(source => source.captureId)) return 'evidence'
    return 'empty'
}

export type Suggestion = { label: string; name: string; detail?: string; cve?: boolean }
export type Vulnerability = { id: string; description: string; published: number; score: number }

const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

function pairs(value: string) {
    const result = new Set<string>()
    for (let i = 1; i < value.length; i++) result.add(value.slice(i - 1, i + 1))
    return result
}

function similarity(query: string) {
    const key = normalize(query)
    const queryPairs = pairs(key)
    return (name: string) => {
        const value = normalize(name)
        if (!value || !key) return 0
        if (value === key) return 1
        const other = pairs(value)
        let common = 0
        for (const pair of other) if (queryPairs.has(pair)) common++
        return 2 * common / Math.max(1, queryPairs.size + other.size)
    }
}

export function relatedSearches(query: string, incidents: { actor: string; company: string }[],
    vulnerabilities: Vulnerability[], now = Date.now(), random = Math.random): Suggestion[] {
    const key = normalize(query)
    const rank = similarity(query)
    const results: Suggestion[] = []
    for (const field of ['actor', 'company'] as const) {
        const names = new Set(incidents.map(row => row[field].trim()))
        const candidates = [...names].filter(name => name.length >= 2 && name.length <= 200
            && !/^(unknown|unavailable|n\/a|undisclosed|anonymous|unnamed|not disclosed)$/i.test(name)
            && normalize(name) && normalize(name) !== key && !/[\\/]/.test(name))
        const [best] = candidates.map(name => ({ name, score: rank(name) })).sort((a, b) => b.score - a.score)
        if (best) results.push({ name: best.name, label: field === 'actor' ? 'Threat actor' : 'Company' })
    }

    const recent = vulnerabilities.filter(cve => /^CVE-\d{4}-\d{4,}$/.test(cve.id) && normalize(cve.id) !== key
        && cve.published <= now && now - cve.published <= 14 * 86400000)
    const [match] = recent.map(cve => {
        const words = cve.description.match(/[\p{L}\p{N}.-]{4,}/gu) ?? []
        const score = key.length >= 3 && normalize(cve.description).includes(key) ? 1
            : Math.max(/^cve\d/.test(key) ? rank(cve.id) : 0,
                ...words.filter(word => Math.abs(word.length - key.length) <= 2).map(rank))
        return { cve, score }
    }).filter(item => item.score >= 0.7).sort((a, b) => b.score - a.score || b.cve.score - a.cve.score)
    const serious = recent.filter(cve => cve.score >= 7 && cve.score <= 10)
    const selected = match?.cve ?? serious[Math.floor(random() * serious.length)]
    if (selected) results.push({
        name: selected.id, cve: true,
        label: match ? 'Related CVE' : 'Recent high-severity CVE',
        detail: [selected.score ? 'CVSS ' + selected.score.toFixed(1) : '',
            new Date(selected.published).toISOString().slice(0, 10)].filter(Boolean).join(' · '),
    })
    return results
}
