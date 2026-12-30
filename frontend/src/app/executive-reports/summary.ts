import type { DwmAlert } from '@/utils/dwm/product'

type Match = Pick<DwmAlert, 'id' | 'firstSeenAt' | 'severity' | 'matchedTerm' | 'reviewState'> & { deliveryState?: string }

function period() {
    return { matches: 0, priority: 0, openPriority: 0, vendors: new Set<string>() }
}

export function summarize(alerts: Match[], end: number, days: number) {
    const start = end - days * 86400000
    const previous = start - days * 86400000
    const current = period()
    const prior = period()
    const terms = new Map<string, { term: string, now: number, before: number, openPriority: number }>()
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
        const priority = entry.severity === 'critical' || entry.severity === 'high'
        const open = priority && !['resolved', 'closed', 'suppressed'].includes(entry.reviewState) && entry.deliveryState !== 'muted'
        bucket.matches++
        if (priority) bucket.priority++
        if (open) bucket.openPriority++
        const term = entry.matchedTerm.value.trim().toLowerCase()
        if (entry.matchedTerm.kind !== 'vendor' || !term) continue
        bucket.vendors.add(term)
        const row = terms.get(term) ?? { term, now: 0, before: 0, openPriority: 0 }
        if (bucket === current) {
            row.now++
            if (open) row.openPriority++
        } else row.before++
        terms.set(term, row)
    }
    const suppliers = [...terms.values()].filter(row => row.now)
        .sort((a, b) => b.openPriority - a.openPriority || b.now - a.now || a.term.localeCompare(b.term))
    return {
        start, previous, end, undated,
        metrics: [
            { label: 'New matches', now: current.matches, before: prior.matches },
            { label: 'High or critical', now: current.priority, before: prior.priority },
            { label: 'Distinct vendors', now: current.vendors.size, before: prior.vendors.size },
        ],
        openPriority: current.openPriority,
        suppliers,
    }
}

export function reviewAdvice(report: ReturnType<typeof summarize>) {
    const count = report.openPriority
    const supplier = report.suppliers[0]
    if (count) {
        const first = supplier?.openPriority
            ? ' Start with ' + supplier.term + ' and verify the claim with your supplier contact.'
            : ' Verify the evidence and assign an owner.'
        return count + (count === 1 ? ' high or critical match needs review.' : ' high or critical matches need review.') + first
    }
    if (!report.metrics[0].now) {
        return 'No new matches for this period. Check that your watchlist still covers key suppliers, domains and brands.'
    }
    return 'No high or critical matches from this period are awaiting review. Check lower severity matches for recurring activity.'
}
