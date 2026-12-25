import { runSshCommand, targetFor, type HostConsoleName } from '#utils/hostSshTransport.ts'
import { vmNamePattern, widgetProbe } from './widgetProbe.ts'

export type WidgetVm = { name: string, primary_host: string, created: string, owner: string }
type Severity = 'unknown' | 'ok' | 'warning' | 'critical' | 'stopped'
type Reading = { name: string, severity: Severity, lines: string[], score: number, partial: boolean }
const categories = [
    'Memory or disk exhausted', 'Service failure', 'HTTP 502', 'Other HTTP 5xx', 'Connection failure', 'Error',
]
const activity = ['Service started', 'Service stopped', 'HTTP 2xx']
const weights = [20, 12, 4, 3, 2, 1]

export function summarize(name: string, samples: unknown): Reading {
    const unavailable: Reading = { name, severity: 'unknown', lines: ['Logs unavailable'], score: 0, partial: true }
    if (samples === 'stopped') return { name, severity: 'stopped', lines: ['VM stopped'], score: 0, partial: false }
    if (!Array.isArray(samples) || !samples.length || samples.length > 17) return unavailable
    const totals = categories.map(() => 0)
    const recent: string[] = []
    let hasSample = false
    let hasTimedError = false
    let partial = false
    for (const row of samples) {
        if (row === 'partial') { partial = true; continue }
        if (typeof row !== 'string') return unavailable
        const event = /^event (Docker|System) (\d{4}-\d\d-\d\dT([01]\d|2[0-3]):([0-5]\d):[0-5]\d) ([1-9])$/.exec(row)
        if (event) {
            const [, source, time, hour, minute, kind] = event
            const age = Date.now() - Date.parse(time + 'Z')
            const index = Number(kind) - 1
            if (hasSample && (totals[index] || activity[index - categories.length]) && age >= -60000 && age < 16 * 60000) {
                if (index < categories.length) hasTimedError = true
                recent.push(`${hour}:${minute}Z · ${source} · ${categories[index] ?? activity[index - categories.length]}`)
            }
            continue
        }
        if (!/^sample(?: \d{1,3}){6}$/.test(row)) return unavailable
        hasSample = true
        const counts = row.split(' ').slice(1).map(Number)
        if (counts.reduce((sum, n) => sum + n, 0) > 200) return unavailable
        counts.forEach((count, index) => { totals[index] += count })
    }
    const events = totals.map((count, index) => ({ count, category: categories[index], weight: count * weights[index] }))
        .filter(event => event.count).sort((a, b) => b.weight - a.weight)
    if (!hasSample || (!events.length && partial)) return unavailable
    const score = events.reduce((sum, event) => sum + event.weight, 0)
    const lines = recent.length && (!score || hasTimedError) ? recent.slice(0, 3) : events.slice(0, 3).map(event => `${event.count} × ${event.category}`)
    if (!lines.length) lines.push('No recent errors detected')
    return { name, severity: score >= 12 ? 'critical' : score ? 'warning' : 'ok', lines, score, partial }
}

async function inspect(host: HostConsoleName, rows: WidgetVm[]) {
    if (!rows.length) return []
    try {
        const input = widgetProbe(rows.map(row => row.name))
        const raw = await runSshCommand(targetFor(host), 'python3 -', input, { timeoutMs: 15000, maxOutputBytes: 262144 })
        const data: unknown = JSON.parse(raw)
        if (Array.isArray(data) && data.length === rows.length) return rows.map((row, i) => summarize(row.name, data[i]))
    } catch { /* Keep host and guest errors out of the response. */ }
    return rows.map(row => summarize(row.name, null))
}

async function collect(rows: WidgetVm[]) {
    const groups: Record<HostConsoleName, WidgetVm[]> = { inspur: [], ovh: [] }
    const missing: Reading[] = []
    for (const row of rows) {
        const host = row.primary_host === 'ovhcloud' ? 'ovh' : row.primary_host
        if (!vmNamePattern.test(row.name) || (host !== 'inspur' && host !== 'ovh')) missing.push(summarize(row.name, null))
        else groups[host].push(row)
    }
    const batches = await Promise.all([inspect('inspur', groups.inspur), inspect('ovh', groups.ovh)])
    const readings = [...batches.flat(), ...missing].sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    return {
        checkedAt: new Date().toISOString(),
        worst: readings[0]?.score ? readings[0].name : null,
        partial: readings.some(row => row.partial),
        machines: readings.map(({ name, severity, lines }) => ({ name, severity, lines })),
    }
}

// Share one bounded scan only for an identical, freshly authorized roster.
// Include ownership and creation time so a recreated VM cannot inherit logs.
const scans = new Map<string, { expires: number, result: ReturnType<typeof collect> }>()
let pending = 0
export function widgetDiagnostics(rows: WidgetVm[], organizationId: string | null) {
    const now = Date.now()
    for (const [key, entry] of scans) if (entry.expires <= now) scans.delete(key)
    const key = JSON.stringify([organizationId, rows])
    const hit = scans.get(key)
    if (hit) return hit.result
    if (pending >= 4 || scans.size >= 128) return null
    pending++
    const result = collect(rows).finally(() => { pending-- })
    scans.set(key, { result, expires: now + 60000 })
    return result
}
