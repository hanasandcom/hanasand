import { expect, test } from 'bun:test'
import { confirmedPowerState } from '../../src/utils/vms/powerReceipt.ts'

test('a verified transition is independent of the guest service setup state', () => {
    const receipt = { name: 'sample', status: 'running', ok: true }
    expect(confirmedPowerState(receipt, 'sample', 'running')).toBe('running')
    expect(confirmedPowerState({ ...receipt, status: 'Stopped' }, 'sample', 'stopped')).toBe('stopped')
})

test('mismatched, failed or incomplete host receipts still require a status check', () => {
    const receipt = { name: 'sample', status: 'running', ok: true }
    for (const change of [{ name: 'other' }, { ok: false }, { status: 'error' }, { status: 'stopped' }, { status: null }]) {
        expect(confirmedPowerState({ ...receipt, ...change }, 'sample', 'running')).toBeUndefined()
    }
    expect(confirmedPowerState({}, 'sample', 'running')).toBeUndefined()
})
