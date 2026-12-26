import { expect, test } from 'bun:test'
import { app, day, operations, state } from './fixture.ts'

test('requires an administrator and the exact typed VM name before changing anything', async () => {
    for (const [id, confirmation, status] of [['', 'cashflow', 401], ['member', 'cashflow', 403], ['admin', 'Cashflow', 400], ['admin', 'cashflow ', 400], ['admin', '', 400]] as const) {
        expect((await app.inject({ method: 'DELETE', url: '/vm/cashflow', headers: { id }, payload: { confirmation } })).statusCode).toBe(status)
        expect(state.vm.deleted_at).toBeNull()
        expect(state.instance.status).toBe('Running')
    }
    expect((await app.inject({ method: 'DELETE', url: '/vm/cashflow', headers: { id: 'admin' }, payload: { confirmation: 'cashflow' } })).statusCode).toBe(200)
})

test('emails the VM owner and organization administrators once when deletion is scheduled', async () => {
    const response = await app.inject({ method: 'DELETE', url: '/vm/cashflow', headers: { id: 'admin' }, payload: { confirmation: 'cashflow' } })
    expect(response.statusCode).toBe(200)
    expect(state.sentEmails).toEqual([
        { to: 'owner@example.test', subject: 'VM cashflow scheduled' },
        { to: 'admin@example.test', subject: 'VM cashflow scheduled' },
    ])

    await app.inject({ method: 'DELETE', url: '/vm/cashflow', headers: { id: 'admin' }, payload: { confirmation: 'cashflow' } })
    expect(state.sentEmails).toHaveLength(2)
})

test('preserves the disk, disables startup, and retries without extending the 14-day deadline', async () => {
    await operations.scheduleVmDeletion('cashflow', 'cashflow')
    const deadline = state.vm.delete_after
    expect(Date.parse(deadline) - state.now).toBe(14 * day)
    expect(state.instance.status).toBe('Stopped')
    expect(state.instance.ephemeral).toBe(false)
    expect(state.instance.config[operations.deletionMarker]).toBe(deadline)
    expect(state.instance.config['boot.autostart']).toBe('false')
    state.failAt = 'stop'
    state.now += 5 * day
    await operations.scheduleVmDeletion('cashflow', 'cashflow')
    await operations.maintainDeletedVms()
    expect(state.vm.delete_after).toBe(deadline)
    expect(state.removed).toBe(0)
})

test('deleting a confirmed missing instance removes only its record immediately', async () => {
    state.instance = null
    const response = await app.inject({ method: 'DELETE', url: '/vm/cashflow', headers: { id: 'admin' }, payload: { confirmation: 'cashflow' } })
    expect(response.statusCode).toBe(200)
    expect(response.json().message).toBe('Missing VM record deleted.')
    expect(state.vm).toBeNull()
    expect(state.removed).toBe(0)
})

test('host outages and reappearing instances prevent immediate cleanup', async () => {
    const instance = state.instance
    state.instance = null
    state.failAt = 'host'
    await expect(operations.scheduleVmDeletion('cashflow', 'cashflow')).rejects.toThrow('Host unavailable')
    expect(state.vm.deleted_at).toBeNull()
    state.failAt = ''
    state.instance = instance
    state.vm.deleted_at = new Date(state.now).toISOString()
    state.vm.deletion_restore = { instanceMissing: true }
    await expect(operations.scheduleVmDeletion('cashflow', 'cashflow')).rejects.toThrow('Instance found')
    expect(state.instance.status).toBe('Running')
    expect(state.vm).not.toBeNull()
})

test('anonymous VM is scheduled exactly 24 hours after recorded shutdown', async () => {
    state.vm.owner = 'anonymous'
    state.vm.organization_id = null
    state.vm.powered_off_at = new Date(state.now).toISOString()
    state.instance.status = 'Stopped'
    await operations.maintainDeletedVms()
    expect(state.vm.deleted_at).toBeNull()
    expect(state.vm.delete_after).toBeNull()

    state.now += day - 1
    await operations.maintainDeletedVms()
    expect(state.vm).not.toBeNull()

    state.now += 1
    await operations.maintainDeletedVms()
    expect(state.vm).toBeNull()
    expect(state.removed).toBe(1)
})

test('running anonymous VM is not deleted when its old stop deadline expires', async () => {
    state.vm.owner = 'anonymous'
    state.vm.powered_off_at = new Date(state.now - day).toISOString()
    state.instance.status = 'Running'

    await operations.maintainDeletedVms()

    expect(state.vm).not.toBeNull()
    expect(state.vm.powered_off_at).toBeNull()
    expect(state.instance.status).toBe('Running')
    expect(state.removed).toBe(0)
})

test('waits for the LXD configuration operation before stopping the VM', async () => {
    state.operationId = 'quarantine-config'
    let completeWait!: () => void
    let signalWaitStarted!: () => void
    state.waitGate = new Promise(resolve => { completeWait = resolve })
    const waitStarted = new Promise<void>(resolve => { signalWaitStarted = resolve })
    state.onWaitStarted = signalWaitStarted

    const deletion = operations.scheduleVmDeletion('cashflow', 'cashflow')
    await waitStarted
    try {
        expect(state.waitCalls).toEqual([['quarantine-config', 90]])
        expect(state.instance.status).toBe('Running')
        expect(state.instance.config['boot.autostart']).toBe('true')
    } finally {
        completeWait()
    }
    await deletion
    expect(state.instance.status).toBe('Stopped')
    expect(state.instance.config['boot.autostart']).toBe('false')
    expect(state.vm.deletion_error).toBeNull()
})

test('a failed LXD configuration operation leaves the VM running and scheduled for retry', async () => {
    state.operationId = 'failed-quarantine-config'
    state.waitResult = { metadata: { status_code: 400, err: 'Configuration update failed.' } }
    await expect(operations.scheduleVmDeletion('cashflow', 'cashflow')).rejects.toThrow('Configuration update failed.')
    expect(state.waitCalls).toEqual([['failed-quarantine-config', 90]])
    expect(state.vm.deleted_at).not.toBeNull()
    expect(state.vm.deletion_error).toBe('Configuration update failed.')
    expect(state.instance.status).toBe('Running')
    expect(state.instance.ephemeral).toBe(true)
    expect(state.instance.config['boot.autostart']).toBe('true')
})

test('failed stop keeps recovery information and the original deadline for retry', async () => {
    state.failAt = 'stop'
    await expect(operations.scheduleVmDeletion('cashflow', 'cashflow')).rejects.toThrow('Failed to stop')
    expect(state.vm.deletion_restore).not.toBeNull()
    expect(state.vm.deletion_error).toBe('Failed to stop')
    const deadline = state.vm.delete_after
    state.failAt = ''; state.now += day
    await operations.maintainDeletedVms()
    expect(state.instance.status).toBe('Stopped')
    expect(state.vm.delete_after).toBe(deadline)
    expect(state.vm.deletion_error).toBeNull()
})

test('a failed copy or second permission check leaves the original running without a deletion deadline', async () => {
    await expect(operations.scheduleVmDeletion('cashflow', 'cashflow', async () => {
        throw new Error('Verification failed')
    })).rejects.toThrow('Verification failed')
    expect(state.vm.deleted_at).toBeNull()
    expect(state.vm.delete_after).toBeNull()
    expect(state.instance.status).toBe('Running')
    expect(state.removed).toBe(0)
})
