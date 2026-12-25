import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'

const events: string[] = []
let admin = true
let receipt = 'converted'
let access = true
let used = false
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
    getLocalLxdInstance: async () => ({ status: 'Running', type: 'virtual-machine', created_at: '2026-12-25' }),
    provisionLocalLxdInstance: async () => { events.push('provision') },
    lxdRequest: async () => ({ metadata: used ? ['/1.0/instances/target'] : [] }),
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
const { default: transfer } = await import('../../src/handlers/vms/transfer.ts')
const app = Fastify()
app.post('/vm/:id/transfer', transfer)
afterAll(async () => { await app.close(); mock.restore() })
beforeEach(() => {
    admin = true
    receipt = 'converted'
    access = true
    used = false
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
test('duplicate copies content without scheduling deletion', async () => {
    admin = false
    expect(await request('duplicate')).toBe(202)
    expect(events).toContain('vm.transfer.verified')
    expect(events).not.toContain('schedule')
})
for (const failure of ['corrupt', 'revoked']) {
    test('no deletion after ' + failure + ' copy or permission', async () => {
        receipt = failure
        expect(await request()).toBe(202)
        expect(events).toContain('vm.transfer.failed')
        expect(events).not.toContain('schedule')
    })
}
