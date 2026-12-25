import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'

const events: string[] = []
let admin = true
let receipt = 'converted'
let access = true
let used = false
let stopped = false
const vm = { owner: 'owner', organization_id: null, primary_host: 'inspur' }
mock.module('#constants', () => ({ default: { vm_host_id: 'inspur' } }))
mock.module('#db', () => ({ default: async (sql: string) => {
    if (sql.includes('INSERT')) events.push('reserve')
    return { rows: access ? [vm] : [] }
} }))
mock.module('#utils/vms/access.ts', () => ({ requireVmAccess: async () => ({ id: 'owner', name: 'original', admin }) }))
mock.module('#utils/contentOrganization.ts', () => ({ requestedContentOrganization: () => null }))
mock.module('#utils/auth/organizationPageAccess.ts', () => ({ hasHanasandInternalPageAccess: async () => admin }))
mock.module('#utils/vms/lifecycleLock.ts', () => ({ vmLifecycleLock: async (_name: string, work: () => Promise<void>) => work() }))
mock.module('#utils/vms/lxd.ts', () => ({
    getLocalLxdInstance: async (name: string) => ({
        status: stopped || name === 'target' && events.includes('disk') ? 'Stopped' : 'Running',
        type: 'virtual-machine', created_at: '2026-12-25',
        config: { 'volatile.uuid': name, 'boot.autostart': 'false' },
        devices: { root: { type: 'disk', path: '/', pool: 'data' } },
    }),
    provisionLocalLxdInstance: async () => { events.push('provision') },
    lxdRequest: async (path: string, options?: { method: string, body: { source?: { type: string, source: string } } }) => {
        if (options?.method === 'DELETE') events.push('remove snapshot')
        if (path.endsWith('/snapshots')) events.push('snapshot')
        if (options?.body?.source?.type === 'copy' && options.body.source.source.startsWith('original/duplicate-')) events.push('disk')
        return { metadata: used ? ['/1.0/instances/target'] : [], operation: 'op' }
    },
    waitForLxdOperation: async () => {},
    refreshLocalLxdDetails: async () => {},
    updateLocalLxdConfig: async () => {},
}))
mock.module('#utils/vms/homeTransfer.ts', () => ({ transferHome: async () => {
    events.push('copy')
    if (receipt === 'revoked') { admin = false; return 'compatible' }
    return receipt
} }))
mock.module('#utils/vms/status.ts', () => ({ localVmStatus: async () => ({ status: 'Running' }), invalidateLiveVmStatus: () => {} }))
mock.module('#utils/vms/deletion.ts', () => ({
    scheduleVmDeletion: async (_name: string, _confirmation: string, before: () => Promise<void>) => {
        await before()
        events.push('schedule')
        return {}
    },
}))
mock.module('#utils/systemEvent.ts', () => ({ recordSystemEvent: async (_req: unknown, input: { actionType: string }) => {
    events.push(input.actionType)
} }))
mock.module('../../src/handlers/vms/post.ts', () => ({ normalizeProvisionOptions: () => ({}) }))
mock.module('../../src/handlers/vms/delete.ts', () => ({ notifyDeletion: async () => { events.push('notify') } }))
const { diskClonePlan } = await import('../../src/utils/vms/diskClone.ts')
const { default: transfer } = await import('../../src/handlers/vms/transfer.ts')
const app = Fastify()
app.post('/vm/:id/transfer', transfer)
afterAll(async () => { await app.close(); mock.restore() })
beforeEach(() => {
    admin = true
    receipt = 'converted'
    access = true
    used = false
    stopped = false
    events.length = 0
})
async function request(mode = 'switch', confirmation = 'original', name = 'target') {
    const response = await app.inject({ method: 'POST', url: '/vm/original/transfer', payload: { name, os: 'debian-13', mode, confirmation } })
    await new Promise(resolve => setImmediate(resolve))
    return response.statusCode
}
test('switch requires typed name and administrator rights, both modes require unused names and authorized sources', async () => {
    expect(await request('switch', 'other')).toBe(400)
    expect(await request('duplicate', '', 'original')).toBe(400)
    expect(await request('duplicate', '', '../new')).toBe(400)
    admin = false
    expect(await request()).toBe(403)
    used = true
    expect(await request('duplicate')).toBe(409)
    access = false
    expect(await request('duplicate')).toBe(403)
    expect(events).toEqual([])
})
test('only a verified switch schedules the source and notifies its owner', async () => {
    expect(await request()).toBe(202)
    expect(events).toEqual(['reserve', 'vm.transfer.started', 'provision', 'copy', 'vm.transfer.verified',
        'schedule', 'notify', 'vm.deletion_scheduled'])
})
for (const state of ['Stopped', 'Running']) {
    test(state + ' duplicate copies the disk without reinstall, file transfer or source deletion', async () => {
        admin = false
        stopped = state === 'Stopped'
        expect(await request('duplicate')).toBe(202)
        expect(events).toEqual(['reserve', 'vm.transfer.started', 'snapshot', 'disk', 'remove snapshot', 'vm.transfer.verified'])
    })
}
test('clone removes fixed addresses, forwarding and setup instructions and refuses shared writable disks', () => {
    const vm = { type: 'virtual-machine', status: 'Running',
        config: { 'limits.cpu': '2', 'limits.memory': '4GiB',
            'user.hanasand.setup_plan': 'old', 'cloud-init.user-data': 'installer', 'boot.autostart': 'true' },
        devices: { root: { type: 'disk', path: '/', pool: 'data' },
            eth0: { type: 'nic', network: 'bridge', 'ipv4.address': '192.0.2.1', hwaddr: '00:11:22:33:44:55' },
            proxy: { type: 'proxy' } } }
    const plan = diskClonePlan(vm, 'original', 'target')
    expect(plan.config['limits.cpu']).toBe('2')
    expect(plan.config['limits.memory']).toBe('4GiB')
    expect(plan.config['boot.autostart']).toBe('false')
    expect(plan.config['user.hanasand.setup_plan']).toBe('')
    expect(plan.config['cloud-init.user-data']).not.toContain('installer')
    expect(plan.devices.eth0).toEqual({ type: 'nic', network: 'bridge', name: 'eth0' })
    expect(plan.devices.proxy).toEqual({ type: 'none' })
    const devices = { ...vm.devices, volume: { type: 'disk', path: '/data', source: 'shared' } }
    expect(() => diskClonePlan({ ...vm, devices }, 'original', 'target')).toThrow('Detach extra disks')
})
test('file migration to another OS still keeps the original on request', async () => {
    admin = false
    expect(await request('migrate')).toBe(202)
    expect(events).toEqual(['reserve', 'vm.transfer.started', 'provision', 'copy', 'vm.transfer.verified'])
})
for (const failure of ['corrupt', 'revoked']) {
    test('no deletion after ' + failure + ' copy or permission', async () => {
        receipt = failure
        expect(await request()).toBe(202)
        expect(events).toContain('vm.transfer.failed')
        expect(events).not.toContain('schedule')
    })
}
