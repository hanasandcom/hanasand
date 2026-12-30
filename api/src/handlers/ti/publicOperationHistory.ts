import { iso, record, records, strings, text } from './publicTiProjections.ts'

export function publicOperationHistory(candidate: Record<string, unknown>) {
    const history = record(candidate.history)
    const count = history.count
    const first = iso(history.first)?.slice(0, 10)
    const last = iso(history.last)?.slice(0, 10)
    const checkedAt = iso(candidate.checkedAt)
    if (!Number.isSafeInteger(count) || count < 1 || !first || !last || !checkedAt || first > last || last > checkedAt) return
    const { recent, previous, through } = record(history.comparison)
    const validCounts = [recent, previous].every(n => Number.isSafeInteger(n) && n >= 0) && recent + previous <= count
    const lastCompleteDay = new Date(Date.parse(checkedAt) - 86400000).toISOString().slice(0, 10)
    const observed = record(history.observedComparison)
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10)
    const validObserved = observed.basis === 'rss' && observed.through === yesterday
        && [observed.recent, observed.previous].every(n => Number.isSafeInteger(n) && n >= 0)
        && Number.isSafeInteger(observed.recent + observed.previous) && observed.recent + observed.previous > 0
    const comparison = validObserved && through !== yesterday
        ? { recent: observed.recent, previous: observed.previous, through: yesterday, basis: 'rss' }
        : validCounts && through === lastCompleteDay ? { recent, previous, through } : undefined
    const ranked = (values: unknown, allowed: RegExp, total: number) => {
        let remaining = total
        return records(values).slice(0, 12).flatMap(item => {
            const name = text(item.name)
            if (!name || !allowed.test(name) || !Number.isSafeInteger(item.count) || item.count < 1 || item.count > remaining) return []
            remaining -= item.count
            return [{ name, count: item.count }]
        })
    }
    const coverage = (n: number) => Number.isSafeInteger(n) && n >= 0 && n <= count ? n : 0
    const located = coverage(history.located)
    const classified = coverage(history.classified)
    return {
        count, first, last, checkedAt, located, classified, ...(comparison ? { comparison } : {}),
        countries: ranked(history.countries, /^[A-Z]{2}$/, located),
        sectors: ranked(history.sectors, /^[A-Za-z][A-Za-z &-]{1,60}$/, classified),
        months: ranked(history.months, /^\d{4}-(?:0[1-9]|1[0-2])$/, count),
        lineage: strings(candidate.lineage).filter(label => /^[\p{L}\p{N} _-]{2,60}$/u.test(label)).slice(0, 10),
    }
}
