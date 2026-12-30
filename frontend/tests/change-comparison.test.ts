import { expect, test } from 'bun:test'
import { compareChange, sampleText } from '../src/app/dashboard/logs/changeComparison'
import type { LogEvent } from '../src/utils/logs/search'

const change = Date.UTC(2026, 0, 1)
const minute = 60000
function event(offset: number, duration: unknown = 10, status = 502): LogEvent {
    return {
        id: String(offset), event_timestamp: new Date(change + offset).toISOString(),
        normalized: { severity: 'high', level: 'error', service: 'api', log_type: 'HttpLogs', host: 'private', message: 'secret',
            http: { status_code: status }, metadata: { duration_ms: duration } },
    }
}

test('change boundary is counted once, end is exclusive, non-HTTP data is not a success', () => {
    const rows = [event(-5 * minute), event(-1), event(0, 0, 200), event(1, null, 0), event(5 * minute)]
    const comparison = compareChange(rows, change, change + 5 * minute, 5)!
    expect(comparison.before.failures).toBe(2)
    expect(comparison.after).toEqual({ events: 2, elevated: 2, requests: 1, failures: 0, p95: null, timed: 1 })
    expect(JSON.stringify(comparison)).not.toMatch(/private|secret/)
})

test('small, missing or unfinished samples never yield a latency estimate', () => {
    expect(compareChange([], change, change + minute, 5)).toBeNull()
    expect(compareChange([], NaN, change, 5)).toBeNull()
    const rows = Array.from({ length: 20 }, (_, i) => event(-i - 1, String(i + 1)))
    const summary = compareChange([...rows, event(-21, null)], change, change + 5 * minute, 5)!
    expect(summary.before.p95).toBe(19)
    expect(sampleText(summary.after)).toBe('No matching events')
})
