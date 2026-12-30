import { expect, test } from 'bun:test'
import { series, summarizeTelemetry, type Reading } from '../src/app/dashboard/applications/telemetrySeries'

const sample: Reading = {
    at: '2026-12-30T00:00:00Z', deployment: 'a', cpu: 10, memory: 4, incoming: 10, outgoing: 20, latency: 30, status: 200,
}

test('probes distinguish missing telemetry, a refused connection and a server error', () => {
    const totals = summarizeTelemetry([sample, sample, { ...sample, status: null }, { ...sample, status: 0, latency: null },
        { ...sample, status: 503, latency: 60, incoming: 1, deployment: 'b' }])
    expect(totals.checks).toBe(4)
    expect(totals.unavailable).toBe(1)
    expect(totals.uptime).toBe(50)
    expect(totals.errors).toBe(25)
    expect(totals.latency).toBe(40)
    expect(totals.incoming).toBe(1)
})

test('buckets do not fabricate checks in gaps or count missing data as zero', () => {
    const rows = series([sample, { ...sample, at: '2026-12-30T00:05:00Z', cpu: 20 },
        { ...sample, at: '2026-12-30T01:00:00Z', status: null }], 15)
    expect(rows.length).toBe(2)
    expect(rows[0].cpu).toBe(15)
    expect(rows[1].cpu).toBeNull()
    expect(rows[1].uptime).toBeNull()
})
