import { expect, test } from 'bun:test'
import { decision, eligible, modelInput, parseReading } from '../../src/utils/recovery/policy.ts'

const id = 'a'.repeat(64)
const sample = { id, state: 'unhealthy' as const, seconds: 300, streak: 3, restarts: 0 }

test('only persistent failure of the confirmed container is eligible', () => {
    expect(eligible(sample, id, 3)).toBe(true)
    expect(eligible(sample, id, 2)).toBe(false)
    expect(eligible(sample, 'b'.repeat(64), 3)).toBe(false)
    for (const change of [{ seconds: 299 }, { streak: 2 }, { state: 'starting' as const }, { state: 'healthy' as const }]) {
        expect(eligible({ ...sample, ...change }, id, 3)).toBe(false)
    }
})

test('untrusted readings fail closed and only counters and health reach the model', () => {
    for (const change of [{ id: 'bad' }, { seconds: -1 }, { streak: 1.5 }, { state: 'unknown' }, { restarts: '0' }]) {
        expect(() => parseReading(JSON.stringify({ ...sample, ...change }))).toThrow()
    }
    const reading = parseReading(JSON.stringify({ ...sample, secret: 'token' }))
    expect(reading).toEqual(sample)
    const input = JSON.stringify(modelInput(reading, 3))
    expect(input).not.toContain('token')
    expect(input).not.toContain(id)
})

test('only an explicit restart response is actionable', () => {
    expect(decision('RESTART\n')).toBe('restart')
    for (const value of ['', 'HOLD', 'restart', 'RESTART another', 'RESTART\nHOLD']) expect(decision(value)).toBe('hold')
})
