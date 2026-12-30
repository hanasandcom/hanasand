import { expect, test } from 'bun:test'
import { healthComparison, logWindow } from '../src/app/dashboard/activity/incidentSignals'

test('correlation counts only exact service events in the selected window and separates errors after launch', () => {
    const now = Date.parse('2026-01-01T10:00:00Z')
    const stamp = (minutes: number) => new Date(now - minutes * 60000).toISOString()
    const event = (age: number, severity = 'high', service = 'api') => ({
        event_timestamp: stamp(age), normalized: { severity, service },
    })
    const rows = [event(-1), event(0, 'notice'), event(1, 'critical'), event(3), event(4, 'high', 'web'), event(61)]
    expect(logWindow(rows, 'api', stamp(2), now, 1)).toEqual({ sampled: 3, severe: 2, afterLaunch: 1 })
    expect(logWindow(rows, 'api', stamp(61), now, 1).afterLaunch).toBeNull()
    expect(logWindow(Array(130).fill(event(1)), 'api', stamp(2), now, 1).sampled).toBe(100)
})

test('verification requires successive checks before reporting a health change', () => {
    const failed = { state: 'unhealthy', checkedAt: '2026-01-01T10:00Z', streak: 3, restarts: 1, seconds: 120 } as const
    const passed = { ...failed, state: 'healthy', checkedAt: '2026-01-01T10:01Z' } as const
    expect(healthComparison(undefined, passed)).not.toContain('now passes')
    expect(healthComparison(failed, passed)).toContain('now passes')
    expect(healthComparison(passed, failed)).toContain('Unhealthy')
    expect(healthComparison(failed, { ...passed, state: 'starting' })).toContain('starting')
})
