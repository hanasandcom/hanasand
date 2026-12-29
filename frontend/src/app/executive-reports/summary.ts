import type { DwmAlert } from '@/utils/dwm/product'

type Match = Pick<DwmAlert, 'id' | 'firstSeenAt' | 'severity' | 'matchedTerm' | 'reviewState'>

export function summarize(alerts: Match[], end: number, days: number) {
    const start = end - days * 86400000
    const previous = start - days * 86400000
    const current = { matches: 0, priority: 0, vendors: new Set<string>() }
    const prior = { matches: 0, priority: 0, vendors: new Set<string>() }
    const terms = new Map<string, number>()
    const seen = new Set<string>()
    let undated = 0
    for (const entry of alerts) {
        if (!entry?.id || !entry.matchedTerm || typeof entry.matchedTerm.value !== 'string') throw new Error('Invalid match')
        if (seen.has(entry.id) || entry.reviewState === 'false_positive') continue
        seen.add(entry.id)
        const time = Date.parse(entry.firstSeenAt)
        if (!Number.isFinite(time)) { undated++; continue }
        if (time < previous || time >= end) continue
        const bucket = time >= start ? current : prior
        bucket.matches++
        if (entry.severity === 'critical' || entry.severity === 'high') bucket.priority++
        const value = entry.matchedTerm.value.trim().toLowerCase()
        if (entry.matchedTerm.kind === 'vendor' && value) {
            bucket.vendors.add(value)
            if (bucket === current) terms.set(value, (terms.get(value) || 0) + 1)
        }
    }
    return {
        start, previous, end, undated,
        metrics: [
            { label: 'New matches', now: current.matches, before: prior.matches },
            { label: 'High or critical', now: current.priority, before: prior.priority },
            { label: 'Distinct vendors', now: current.vendors.size, before: prior.vendors.size },
        ],
        vendors: Array.from(terms).sort((a, b) => b[1] - a[1]).slice(0, 5),
    }
}
