import { expect, test } from 'bun:test'
import { parseBounds, scalingDecision, scalingInstance } from '../../src/utils/vms/autoscalePolicy.ts'

const now = Date.now()
const bounds = { minimum: 1, maximum: 4 }
const readings = (usage: number, cores = 2) => Array.from({ length: 5 }, (_, i) => ({
    created_at: new Date(now - 60000 * i), power_state: 'on', powered_on_at: null,
    cpu_usage_percent: String(usage), cpu_cores: cores,
}))

test('requires strictly increasing whole CPU limits', () => {
    for (const [minimum, maximum] of [[1, 33], [1, 1], [4, 2], [0, 4], [1.1, 3], ['1', 3]]) {
        expect(parseBounds({ minimum, maximum })).toBeNull()
    }
    expect(parseBounds(bounds)).toEqual(bounds)
})

test('moves by one CPU only after sustained pressure and respects bounds', () => {
    for (const [usage, cpu, target] of [[80, 2, 3], [20, 2, 1], [81, 4, 4], [5, 1, 1], [55, 2, 2]]) {
        expect(scalingDecision(bounds, cpu, readings(usage, cpu), now, 0)).toBe(target)
    }
    expect(scalingDecision(bounds, 2, [...readings(90).slice(0, 4), readings(60)[4]], now, 0)).toBe(2)
})

test('rejects stale, partial, duplicated, pre-enable and inconsistent windows', () => {
    const rows = readings(85)
    expect(scalingDecision(bounds, 2, rows, now + 121000, 0)).toBeNull()
    expect(scalingDecision(bounds, 2, rows, now, now - 100000)).toBeNull()
    expect(scalingDecision(bounds, 2, rows.slice(1), now, 0)).toBeNull()
    for (const patch of [{ cpu_cores: 1 }, { power_state: 'off' }, { created_at: rows[1].created_at },
        { cpu_usage_percent: '' }, { cpu_usage_percent: null }, { cpu_usage_percent: 'NaN' }]) {
        expect(scalingDecision(bounds, 2, [{ ...rows[0], ...patch }, ...rows.slice(1)], now, 0)).toBeNull()
    }
})

test('requires an identifiable persistent VM with a numeric CPU limit and version', () => {
    const config = { 'volatile.uuid': 'unit', 'limits.cpu': '2' }
    const machine = { name: 'unit', type: 'virtual-machine', etag: 'version', status: 'Running', config }
    expect(scalingInstance(machine)?.count).toBe(2)
    for (const patch of [{ etag: '' }, { type: 'container' }, { ephemeral: true }, { stateful: true },
        { config: { 'limits.cpu': '1' } }, { config: { ...config, 'limits.cpu': '0-2' } }]) {
        expect(scalingInstance({ ...machine, ...patch })).toBeNull()
    }
})
