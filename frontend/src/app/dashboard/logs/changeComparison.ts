import type { LogEvent } from '@/utils/logs/search'

function numeric(value: unknown) {
    if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value)) return Number(value)
    return typeof value === 'number' && Number.isFinite(value) ? value : NaN
}

function summarize(rows: LogEvent[]) {
    let elevated = 0
    let requests = 0
    let failures = 0
    const durations: number[] = []
    for (const { normalized: event } of rows) {
        if (['critical', 'high'].includes(event.severity)) elevated++
        const http = event.http as { status_code?: unknown } | undefined
        const status = numeric(http?.status_code)
        if (!Number.isInteger(status) || status < 100 || status > 599) continue
        requests++
        if (status >= 500) failures++
        const metadata = event.metadata as { duration_ms?: unknown } | undefined
        const ms = numeric(metadata?.duration_ms)
        if (Number.isFinite(ms) && ms >= 0) durations.push(ms)
    }
    durations.sort((a, b) => a - b)
    const p95 = durations.length >= 20 ? durations[Math.ceil(durations.length * 0.95) - 1] : null
    return { events: rows.length, elevated, requests, failures, p95, timed: durations.length }
}

export function compareChange(rows: LogEvent[], change: number, through: number, minutes: number) {
    const width = minutes * 60000
    if (!Number.isFinite(change) || !Number.isFinite(through) || ![5, 15, 30].includes(minutes) || change + width > through) {
        return null
    }
    const before: LogEvent[] = []
    const after: LogEvent[] = []
    for (const row of rows) {
        const time = Date.parse(row.event_timestamp)
        if (time >= change - width && time < change) before.push(row)
        if (time >= change && time < change + width) after.push(row)
    }
    return { before: summarize(before), after: summarize(after), change: new Date(change).toISOString(), minutes }
}

export function sampleText(sample: ReturnType<typeof summarize>) {
    if (!sample.events) return 'No matching events'
    const rate = sample.requests ? sample.failures + '/' + sample.requests + ' HTTP 5xx' : 'No HTTP statuses'
    const latency = sample.p95 === null ? 'p95 unavailable' : 'p95 ' + sample.p95 + ' ms'
    return [sample.events + ' events', sample.elevated + ' high or critical', rate, latency + ' (' + sample.timed + ' timed)'].join(' · ')
}
