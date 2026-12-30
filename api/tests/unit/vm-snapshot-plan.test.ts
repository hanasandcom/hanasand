import { expect, test } from 'bun:test'
import {
    applySnapshot, compatible, requireRestorePool, snapshotScope, stopped, validatePlan, visibleSnapshots,
} from '../../src/utils/vms/snapshotPlan.ts'

const vm = {
    name: 'sample', status: 'Stopped', type: 'virtual-machine', config: { 'volatile.uuid': 'first', 'limits.cpu': '2' },
    profiles: ['default'], devices: { root: { type: 'disk', path: '/' } },
}
const scope = snapshotScope(vm, 'owner', null)
const name = 'hs-' + scope + '-manual-' + 'a'.repeat(24)
const restore = { scope, action: 'restore' as const, confirmation: vm.name, snapshot: name }

test('disk history remains private after workspace, identity or owner changes', () => {
    const point = { name, created_at: new Date().toISOString() }
    const rows = [point, { ...point, name: 'duplicate-internal' }, { ...point, name: name + '/other' }, { ...point, stateful: true }]
    expect(visibleSnapshots(rows, scope)).toHaveLength(1)
    expect(visibleSnapshots(rows, snapshotScope(vm, 'owner', 'org'))).toHaveLength(0)
    expect(visibleSnapshots(rows, snapshotScope(vm, 'new', null))).toHaveLength(0)
    expect(visibleSnapshots(rows, snapshotScope({ ...vm, config: { 'volatile.uuid': 'second' } }, 'owner', null))).toHaveLength(0)
})

test('only fully stopped independent VM disks with matching settings restore', () => {
    expect(stopped(vm)).toBe(true)
    expect(stopped({ ...vm, status: 'Running' })).toBe(false)
    expect(stopped({ ...vm, stateful: true })).toBe(false)
    expect(stopped({ ...vm, ephemeral: true })).toBe(false)
    expect(stopped({ ...vm, devices: { ...vm.devices, mount: { type: 'disk', path: '/mnt' } } })).toBe(false)
    expect(compatible(vm, vm)).toBe(true)
    expect(compatible(vm, { ...vm, config: { 'limits.cpu': '4' } })).toBe(false)
    expect(compatible(vm, { ...vm, devices: { ...vm.devices, port: { type: 'proxy' } } })).toBe(false)
})

test('typed confirmation, original identity, selection and recovery space required', () => {
    const row = { id: name, createdAt: '', safety: false }
    expect(validatePlan(restore, scope, vm.name, [row])).toBe('')
    expect(validatePlan(restore, scope, 'other', [row])).toBeTruthy()
    expect(validatePlan(restore, 'new', vm.name, [row])).toBeTruthy()
    expect(validatePlan(restore, scope, vm.name, [])).toBeTruthy()
    expect(validatePlan(restore, scope, vm.name, Array(6).fill(row))).toBeTruthy()
})

test('restore requires a verified recovery point and repeated authorization; failure never discards it', async () => {
    const actions: string[] = []
    const io = {
        check: async () => { actions.push('check') },
        save: async (id: string) => { expect(id).toStartWith('hs-' + scope + '-safety-'); actions.push('save') },
        restore: async (id: string) => { expect(id).toBe(name); actions.push('restore') },
        remove: async () => { throw new Error('unexpected delete') },
    }
    await applySnapshot(restore, io)
    expect(actions).toEqual(['check', 'save', 'check', 'restore'])
    actions.length = 0
    await expect(applySnapshot(restore, { ...io, save: async () => { throw Error('full') } })).rejects.toThrow('full')
    expect(actions).toEqual(['check'])
    actions.length = 0
    await expect(applySnapshot(restore, { ...io, check: async () => {
        if (actions.length) throw Error('access changed')
    } })).rejects.toThrow('access changed')
    expect(actions).toEqual(['save'])
})

test('restore fails closed unless LXD confirms the effective root pool uses dir', async () => {
    const instance = { ...vm, expanded_devices: { root: { ...vm.devices.root, pool: 'data' } } }
    const lookup = async (name: string) => ({ name, driver: 'dir' })
    await requireRestorePool(instance, lookup)
    await expect(requireRestorePool(vm, lookup)).rejects.toThrow('Unknown root pool')
    for (const response of [null, { name: 'other', driver: 'dir' }, { name: 'data' }, { name: 'data', driver: 'zfs' }]) {
        await expect(requireRestorePool(instance, async () => response)).rejects.toThrow('Unsupported restore pool')
    }
})
