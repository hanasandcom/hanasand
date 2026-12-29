import { expect, mock, test } from 'bun:test'
mock.module('#constants', () => ({ default: { vm_host_id: 'inspur', lxd_socket_path: '/tmp/test', lxd_project: '' } }))
mock.module('#db', () => ({ withDatabaseAdvisoryLock: async (_key: string, work: () => Promise<unknown>) => work() }))
process.env.VM_NGINX_POOL_SIZE = '2'
const guest = {
    name: 'warmv-abcdef', type: 'virtual-machine', status: 'Running', created_at: new Date().toISOString(),
    config: { 'user.hanasand.nginx_pool': 'ready', 'limits.cpu': '1', 'limits.memory': '2GiB' } as Record<string, string>,
    expanded_devices: { root: { size: '10GiB' } },
}
let inventories = 0
const commands: string[][] = []
mock.module('../../src/utils/vms/lxdTransport.ts', () => ({
    requestLxdJson: async (_socket: string, path: string, options?: {
        body: { config?: object, command?: string[], 'record-output'?: boolean }
    }) => {
        if (path.includes('?recursion')) { inventories++; return { metadata: [guest] } }
        if (path.includes('/wait?')) return { metadata: { status: 'Success', metadata: { return: 0 } } }
        if (options?.body?.command) {
            expect(options.body['record-output']).toBe(true)
            commands.push(options.body.command)
        }
        Object.assign(guest.config, options?.body.config)
        return { operation: '/1.0/operations/test' }
    },
}))
const { claimNginx, matchesNginxPlan } = await import('../../src/utils/vms/nginxPool.ts')
const { publicInstances, physicalName, resolveInstancePath, poolAssignmentPending, clearPoolLookup } = await import('../../src/utils/vms/nginxInstances.ts')
const { ubuntuAptCacheDevice } = await import('../../src/utils/vms/ubuntuAptCache.ts')
const resources = { cpu: '1', memory: '2GiB', disk: '10GiB' }
const html = '<h1>Hello World</h1>'
test('only matching small nginx VMs can consume reserves', () => {
    expect(matchesNginxPlan({ services: ['nginx'], resources })).toBe(true)
    expect(matchesNginxPlan({ services: ['nginx'], resources, os: 'debian-13' })).toBe(false)
    expect(matchesNginxPlan({ services: ['nginx', 'nodejs'], resources })).toBe(false)
    expect(matchesNginxPlan({ services: ['website'], resources, aptPackages: ['tree'] })).toBe(false)
    expect(matchesNginxPlan({ services: ['nginx'], resources: { ...resources, cpu: '2' } })).toBe(false)
    expect(matchesNginxPlan({ services: [], resources })).toBe(false)
})
test('reserves stay private, transfer once, and resolve by login name for future operations', async () => {
    expect(publicInstances([guest])).toEqual([])
    expect(await claimNginx('site1', { services: ['nginx','website'], resources, websiteHtml: html }, 'hash')).toBe(true)
    expect(commands[0]?.slice(-3)).toEqual(['warmv-abcdef', 'site1', Buffer.from(html).toString('base64')])
    expect(publicInstances([guest])[0]?.name).toBe('site1')
    expect(await physicalName('site1')).toBe('warmv-abcdef')
    expect(await resolveInstancePath('/1.0/instances/site1/state')).toBe('/1.0/instances/warmv-abcdef/state')
    expect(await physicalName('other')).toBe('other')
    await expect(physicalName('warmv-abcdef')).rejects.toThrow('Reserved')
    expect(await claimNginx('site2', { services: ['nginx'], resources }, 'other')).toBe(false)
    expect(commands.length).toBe(1)
})
test('apt cache is optional, Ubuntu-only and read-only', () => {
    expect(ubuntuAptCacheDevice('ubuntu-24.04', 'false')).toEqual({})
    expect(ubuntuAptCacheDevice('debian-13', 'true')).toEqual({})
    expect(ubuntuAptCacheDevice('ubuntu-24.04', 'true')['apt-cache']?.readonly).toBe('true')
})

test('only exact starter manifests can claim a project reserve', async () => {
    const { matchesStarter } = await import('../../src/utils/vms/nginxPool.ts')
    const { sandboxStarter } = await import('../../src/utils/vms/sandboxStarter.ts')
    const plan: import('../../src/utils/vms/provisionOnHost.ts').VmProvisionOptions = { os: 'ubuntu-24.04', services: ['nodejs'], nextjsProjectFiles: sandboxStarter,
        resources: { cpu: '2', memory: '4GiB', disk: '20GiB' } }
    expect(matchesStarter(plan)).toBe(true)
    expect(matchesStarter({ ...plan, nextjsProjectFiles: sandboxStarter.slice(1) })).toBe(false)
    expect(matchesStarter({ ...plan, services: ['nginx'] })).toBe(false)
})

test('pending console checks share inventory and cannot resolve a reserve before assignment', async () => {
    const previous = guest.config
    guest.config = { ...previous, 'user.hanasand.nginx_pool': 'assigning', 'user.hanasand.claimed_name': 'new-site' }
    clearPoolLookup()
    const before = inventories
    try {
        expect(await poolAssignmentPending('new-site')).toBe(true)
        expect(await poolAssignmentPending('other')).toBe(false)
        expect(await physicalName('new-site')).toBe('new-site')
        expect(publicInstances([guest])).toEqual([])
        expect(inventories - before).toBe(1)
        guest.config = { ...guest.config, 'user.hanasand.nginx_pool': 'assigned' }
        clearPoolLookup()
        expect(await poolAssignmentPending('new-site')).toBe(false)
        expect(await physicalName('new-site')).toBe('warmv-abcdef')
    } finally {
        guest.config = previous
        clearPoolLookup()
    }
})
