import type { TiSearchResponse } from '@/utils/ti/search'

type Report = TiSearchResponse['recentActivity'][number]

function features(row: Report) {
    const text = [row.title, row.detail].join(' ')
    const methods = text.match(/\b(?:CVE-\d{4}-\d{4,8}|T\d{4}(?:\.\d{3})?|password spraying|watering hole|spear phishing|zero-click)\b/gi)
    return {
        methods: [...new Set(methods?.map(method => method.toUpperCase()))],
        sectors: row.affectedSectors ?? [],
        countries: row.countries ?? [],
    }
}

export function campaignSignals(result: TiSearchResponse) {
    if (result.queryKind !== 'actor' || result.actorIdentity?.ambiguous) return []
    const buckets = new Map<string, Report[]>()
    const reports = result.recentActivity.filter(row => row.victimName?.trim() && !/^(company #|unknown|redacted)|\*/i.test(row.victimName)
        && Number.isFinite(Date.parse(row.date)) && row.corroborationState !== 'contradicted')
        .sort((a,b) => Date.parse(b.date) - Date.parse(a.date))
    for (const row of reports) {
        const { methods, sectors, countries } = features(row)
        for (const method of methods) {
            for (const field of [...sectors, ...countries]) {
                if (!field || /unknown|not stated|undisclosed/i.test(field)) continue
                const key = method + ' · ' + field
                const group = buckets.get(key) ?? []
                if (!group.includes(row)) {
                    group.push(row)
                    buckets.set(key, group)
                }
            }
        }
    }
    const seen = new Set<string>()
    return [...buckets].flatMap(([pattern, reports]) => {
        const start = reports.findIndex((row, i) => reports.slice(i + 1).some(other =>
            Date.parse(row.date) - Date.parse(other.date) <= 14 * 86400000
            && row.victimName!.trim().toLowerCase() !== other.victimName!.trim().toLowerCase()))
        if (start < 0) return []
        const rows = reports.slice(start).filter(row => Date.parse(reports[start].date) - Date.parse(row.date) <= 14 * 86400000)
        const names = new Map(rows.map(row => [row.victimName!.trim().toLowerCase(), row.victimName!]))
        const key = JSON.stringify([...names.keys()].sort())
        if (names.size < 2 || seen.has(key)) return []
        seen.add(key)
        return [{ pattern, victims: [...names.values()], start: rows[rows.length - 1].date, end: rows[0].date }]
    })
}

export function headlineParts(value: string, query: string) {
    const rss = /^Google News(?: [\w-]+)* RSS:\s*/i
    const raw = value.replace(rss, '')
    const title = rss.test(value) && raw.toLowerCase().startsWith(query.toLowerCase() + ' ')
        ? raw.slice(query.length + 1) : raw
    const [headline, tail] = title.split(/\s+-\s+(.+)/, 2)
    if (!tail) return { headline: title, publisher: '' }
    const repeated = tail.toLowerCase().indexOf(headline.slice(0, 12).toLowerCase())
    const publisher = (repeated > 0 ? tail.slice(0, repeated) : tail).trim()
    return publisher.length <= 50 ? { headline, publisher } : { headline: title, publisher: '' }
}
