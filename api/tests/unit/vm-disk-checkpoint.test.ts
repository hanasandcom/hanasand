import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import type { LxdInstance } from '../../src/utils/vms/lxdDetails.ts'
import { checkpointPatch } from '../../src/utils/vms/diskCheckpoint.ts'
import { ubuntuAptCacheDevice } from '../../src/utils/vms/ubuntuAptCache.ts'

mock.module('../../src/constants.ts', () => ({ default: { vm_host_id: 'inspur', lxd_image_alias: '24.04' } }))
mock.module('../../src/utils/db.ts', () => ({ default: async () => ({ rows: [] }) }))
const lxd = await import('../../src/utils/vms/lxd.ts')
const root = { type: 'disk', path: '/', pool: 'data', size: '10GiB' }
const config = { 'limits.memory': '2GiB', 'user.hanasand.provisioning_state': '{"status":"Running"}' }
const base = { name: 'demo', etag: 'v1', status: 'Stopped', type: 'virtual-machine', config, devices: { root } }
let vm: LxdInstance
let failRestore = false
const transitions: Record<string, unknown>[] = []
const reset = lxd.setLxdRequestForTest(async <T>(path: string, options?: { body?: unknown }) => {
    const body = options?.body as Record<string, unknown>
    if (body && path.endsWith('/state')) {
        transitions.push(body)
        if (failRestore) throw new Error('Cannot read checkpoint')
        vm.status = body.action === 'start' ? 'Running' : 'Stopped'
        vm.stateful = body.action === 'stop' && body.stateful === true
    } else if (body) Object.assign(vm, body)
    return { status: 'Success', status_code: 200, metadata: (path.startsWith('/1.0/operations') ? {} : vm) as T }
})
const resetWriter = lxd.setVmDetailsWriterForTest(async () => {})
afterAll(() => { reset(); resetWriter() })
beforeEach(() => { vm = structuredClone(base); failRestore = false; transitions.length = 0 })

test('cold start prepares the next stop, then saves and restores the same guest', async () => {
    await lxd.startExistingVm('demo', vm)
    expect(vm.devices?.root?.['size.state']).toBe('2GiB')
    expect(vm.config?.['migration.stateful']).toBe('true')
    expect((await lxd.setLocalLxdInstanceState('demo', 'stop', { save: true })).stateful).toBe(true)
    await lxd.startExistingVm('demo', vm)
    expect(transitions.map(x => [x.action, x.stateful])).toEqual([['start', undefined], ['stop', true], ['start', true]])
})

test('restore failure never retries as a cold boot', async () => {
    vm.stateful = true
    failRestore = true
    await expect(lxd.startExistingVm('demo', vm)).rejects.toThrow('Cannot read checkpoint')
    expect(transitions).toEqual([{ action: 'start', stateful: true, timeout: 60 }])
})

test('restart and quarantine do not save running memory', async () => {
    await lxd.startExistingVm('demo', vm)
    await lxd.setLocalLxdInstanceState('demo', 'restart')
    await lxd.setLocalLxdInstanceState('demo', 'stop')
    expect(transitions.map(x => x.action)).toEqual(['start', 'stop', 'start', 'stop'])
    expect(transitions.some(x => x.stateful)).toBe(false)
})

test('leave saved, ephemeral, externally configured and shared-device VMs untouched', () => {
    for (const patch of [{ stateful: true }, { ephemeral: true }, { status: 'Running' },
        { config: { ...config, 'migration.stateful': 'false' } }, { devices: { root, other: { type: 'disk' } } }]) {
        expect(checkpointPatch({ ...base, ...patch })).toBeUndefined()
    }
})

test('only the completed installer cache can be detached on a cold start', () => {
    const devices = { root, ...ubuntuAptCacheDevice('ubuntu-24.04', 'true') } as LxdInstance['devices']
    expect(checkpointPatch({ ...base, devices })?.devices).toEqual({ root: { ...root, 'size.state': '2GiB' } })
    expect(checkpointPatch({ ...base, devices, config: { 'limits.memory': '2GiB' } })).toBeUndefined()
})

test('allows both Inspur directory pools and larger guests', () => {
    for (const pool of ['default', 'data']) {
        const patch = checkpointPatch({ ...base, config: { 'limits.memory': '8GiB' }, devices: { root: { ...root, pool } } })
        expect(patch?.devices.root['size.state']).toBe('8GiB')
    }
    expect(checkpointPatch({ ...base, devices: { root: { ...root, pool: 'unknown' } } })).toBeUndefined()
})
