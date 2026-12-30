import type { summarize } from './summary'

export function publicBrief(sample: ReturnType<typeof summarize>, size: number, at: string, status: string) {
    const { days, actors, countries } = sample
    const count = days.reduce((sum, day) => sum + day.count, 0)
    const leading = (entries: [string, number][]) =>
        entries.slice(0, 3).map(([name, hits]) => name + ' (' + hits + ')').join(', ') || 'No named entries'
    return [
        'Hanasand intelligence briefing · ' + at,
        size + ' public records sampled · Feed ' + status,
        count + (count === 1 ? ' claim' : ' claims') + ' dated within the seven UTC dates ending ' + days[6].date + '.',
        'Most cited actors · ' + leading(actors),
        'Reported countries · ' + leading(countries),
        'A claim alone does not establish a breach. Check source evidence before escalating.',
    ].join('\n')
}

export function supplierBrief(rows: unknown, now: number) {
    if (!Array.isArray(rows)) throw new Error('Missing findings')
    const seen = new Set<string>()
    const counts = new Map<string, number>()
    for (const row of rows) {
        if (!row?.id || !row.matchedTerm?.kind) throw new Error('Invalid match')
        if (row.matchedTerm.kind !== 'vendor' || row.reviewState === 'false_positive' || seen.has(row.id)) continue
        const at = Date.parse(row.firstSeenAt)
        if (!Number.isFinite(at) || at >= now || at < now - 7 * 86400000) continue
        const name = row.matchedTerm.value.replace(/\s+/g, ' ').trim().toLowerCase()
        if (!name) continue
        seen.add(row.id)
        counts.set(name, (counts.get(name) ?? 0) + 1)
    }
    const top = Array.from(counts).sort((a, b) => b[1] - a[1]).slice(0, 5)
    return [
        'Confidential · Supplier watchlist · Last seven days',
        counts.size + ' supplier terms matched in available findings by first observation.',
        ...top.map(([name, count]) => name + ' · ' + count),
        'False positives and undated records excluded. Review any matches in Findings.',
    ].join('\n')
}
