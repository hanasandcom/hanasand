type Claim = { country?: string, actor: string, claimTime?: string }
const regions = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' })
export const countries = new Map<string, string>()
for (let i = 0; i < 676; i++) {
    const code = String.fromCharCode(65 + Math.floor(i / 26), 65 + i % 26)
    const name = regions.of(code)
    if (name && !['ZZ', 'EU', 'UN', 'QO', 'EZ'].includes(code)) {
        countries.set(name.toLowerCase(), name)
        countries.set(code.toLowerCase(), name)
    }
}

function rank(values: string[]) {
    const counts = new Map<string, number>()
    for (const name of values) counts.set(name, (counts.get(name) ?? 0) + 1)
    return Array.from(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
}

export function summarize(items: Claim[], now: number) {
    const named = items.flatMap(item => countries.get(item.country?.trim().toLowerCase() ?? '') ?? [])
    const actors = items.map(item => item.actor.trim()).filter(name =>
        name && name.length <= 64 && !/^(unknown|undisclosed|not disclosed|n\/a)/i.test(name))
    const days = Array.from({ length: 7 }, (_, i) => {
        const date = new Date(now - (6 - i) * 86400000).toISOString().slice(0, 10)
        const count = items.filter(item => {
            const time = Date.parse(item.claimTime ?? '')
            return Number.isFinite(time) && new Date(time).toISOString().startsWith(date)
        }).length
        return { date, count }
    })
    return { actors: rank(actors), countries: rank(named), coverage: named.length, days }
}
