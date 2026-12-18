import { expect, test } from 'bun:test'
import { powerDecision, serviceCount } from '../src/handlers/hostWorkloads.ts'

const idle = { runningVmCount: 0, runningServiceCount: 0, unverifiedVmCount: 0 }
test('idle host dispatches immediately, unknown impact never dispatches', () => {
    expect(powerDecision(idle)).toBe('dispatch')
    expect(powerDecision({ ...idle, unverifiedVmCount: 1 })).toBe('unverified')
    expect(() => serviceCount('')).toThrow()
    expect(() => serviceCount('unknown')).toThrow()
    expect(serviceCount('0')).toBe(0)
})
test('active services and guests require matching current impact and host', () => {
    for (const active of [{ ...idle, runningServiceCount: 2 }, { ...idle, runningVmCount: 1 }]) {
        expect(powerDecision(active)).toBe('confirm')
        expect(powerDecision(active, { ...active, confirmedImpact: true, confirmation: 'OVH' }, 'Inspur')).toBe('confirm')
        expect(powerDecision(active, { ...idle, confirmedImpact: true, confirmation: 'Inspur' }, 'Inspur')).toBe('changed')
        expect(powerDecision(active, { ...active, confirmedImpact: true, confirmation: 'Inspur' }, 'Inspur')).toBe('dispatch')
    }
})
