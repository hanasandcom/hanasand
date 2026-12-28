import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import { createHash } from 'node:crypto'

const calls: Array<{ path: string, options?: { method?: string; body?: unknown } }> = []
let created: Record<string, unknown> | undefined
const cachedAliases = new Set<string>()
let darwinHost: string | undefined
let cs2SnapshotAvailable = false
mock.module('../../src/constants.ts', () => ({ default: { get vm_host_id() { return darwinHost }, lxd_image_server: 'https://images.example', lxd_image_alias: '24.04', lxd_socket_path: '/tmp/lxd.sock' } }))
mock.module('../../src/utils/db.ts', () => ({ default: async () => ({ rows: [] }) }))

const { refreshLocalLxdDetails, lxdProjectPath, provisionLocalLxdInstance, setLxdRequestForTest, setVmDetailsWriterForTest, vmImageSource } = await import('../../src/utils/vms/lxd.ts')
const { supportedVmOperatingSystems } = await import('../../src/utils/vms/provisionOnHost.ts')
const { nixosSetupModule } = await import('../../src/utils/vms/nixosSetup.ts')
const { waitForLxdOperation } = await import('../../src/utils/vms/lxdOperations.ts')
const resetRequest = setLxdRequestForTest(async (path, options) => {
    calls.push({ path, options })
    if (path === '/1.0/resources') return { status_code: 200, status: 'Success', metadata: { cpu: { sockets: [
        { cores: [0, 1, 2].map(id => ({ threads: [{ id, online: true, isolated: false }] })) },
    ] } } }
    if (path === '/1.0/networks/lxdbr0/leases') return { status_code: 200, status: 'Success', metadata: [
        { hwaddr: '00:16:3e:00:00:02', address: '192.0.2.2' },
        { hwaddr: '00:16:3e:00:00:ab', address: 'fd00::1' },
        { hwaddr: '00:16:3e:00:00:ab', address: '192.0.2.3' },
    ] }
    if (path.startsWith('/1.0/instances/') && path.endsWith('/state') && options?.method === 'PUT') {
        return { status_code: 200, status: 'Success', metadata: {}, operation: '/1.0/operations/start' }
    }
    if (path.startsWith('/1.0/instances/') && path.endsWith('/exec')) {
        return { status_code: 202, status: 'Accepted', metadata: {}, operation: '/1.0/operations/nixos-exec' }
    }
    if (path === '/1.0/profiles/default') return { status_code: 200, status: 'Success', metadata: { devices: { root: { type: 'disk', path: '/', pool: 'test-pool' } } } }
    if (path.startsWith('/1.0/images/aliases/')) {
        if (!cachedAliases.has(decodeURIComponent(path.split('/').pop() || ''))) throw new Error('LXD returned 404')
        return { status_code: 200, status: 'Success', metadata: { name: path.split('/').pop() } }
    }
    if (path === '/1.0/instances/original-cs2/snapshots/clean') {
        if (!cs2SnapshotAvailable) throw new Error('LXD returned 404')
        return { status_code: 200, status: 'Success', metadata: { name: 'clean' } }
    }
    if (path.startsWith('/1.0/instances/') && path.endsWith('/state')) {
        return { status_code: 200, status: 'Success', metadata: { status: 'Running' } }
    }
    if (path.startsWith('/1.0/instances/')) {
        if (!created) throw new Error('LXD returned 404')
        if (options?.method === 'PATCH' && (options.body as { config: Record<string,string> }).config['user.hanasand.lxd-agent'] === 'pending') {
            created.config = { ...(created.config as object), 'user.hanasand.lxd-agent': 'ready' }
        }
        return { status_code: 200, status: 'Success', metadata: created }
    }
    if (path === '/1.0/instances' && options?.method === 'POST') {
        const body = options.body as Record<string, unknown>
        created = { name: body.name, status: 'Running', type: 'virtual-machine', config: body.config, devices: {}, profiles: ['default'], architecture: 'x86_64' }
        return { status_code: 202, status: 'Accepted', metadata: {}, operation: '/1.0/operations/create' }
    }
    if (path.includes('/1.0/operations/')) return { status_code: 200, status: 'Success', metadata: { status_code: 200, status: 'Success', metadata: { return: 0 } } }
    return { status_code: 200, status: 'Success', metadata: { pending: [], running: [] } }
})

test('every advertised operating system has an image path or an explicit cached-image path', () => {
    const cachedOnly = new Set(['puredarwin', 'kali', 'nixos-26.05'])
    expect(supportedVmOperatingSystems).toHaveLength(12)
    for (const os of supportedVmOperatingSystems) {
        expect(Boolean(vmImageSource(os)) || cachedOnly.has(os)).toBe(true)
    }
})
const resetWriter = setVmDetailsWriterForTest(async () => {})
beforeEach(() => { calls.length = 0; created = undefined; cachedAliases.clear(); cs2SnapshotAvailable = false })
afterAll(() => { resetRequest(); resetWriter() })

test('LXD project scoping preserves other query parameters and replaces stale project values', () => {
    expect(lxdProjectPath('/1.0/instances?recursion=1', 'hanasand-vm-stage')).toBe('/1.0/instances?recursion=1&project=hanasand-vm-stage')
    expect(lxdProjectPath('/1.0/instances/foo?project=default', 'hanasand-vm-stage')).toBe('/1.0/instances/foo?project=hanasand-vm-stage')
    expect(lxdProjectPath('/1.0/instances/foo', '')).toBe('/1.0/instances/foo')
})

test('LXD project scoping is retained when waiting on an operation URL', async () => {
    let requestedPath = ''
    await waitForLxdOperation(async path => {
        requestedPath = path
        return { status_code: 200, status: 'Success', metadata: { status_code: 200, status: 'Success' } }
    }, '/1.0/operations/example?project=hanasand-vm-stage', 30)
    expect(requestedPath).toBe('/1.0/operations/example/wait?project=hanasand-vm-stage&timeout=30')
})

test('LXD keeps waiting when a copy long-poll hits a transient deadline', async () => {
    let attempts = 0
    const result = await waitForLxdOperation(async () => {
        attempts += 1
        if (attempts === 1) throw new Error('context deadline exceeded')
        return { status_code: 200, status: 'Success', metadata: { status_code: 200, status: 'Success' } }
    }, '/1.0/operations/copy', 60)
    expect(attempts).toBe(2)
    expect(result?.metadata).toMatchObject({ status: 'Success' })
})

test.serial('LXD creates a full VM with the selected resources, Docker setup, and cloud-init user data', async () => {
    await provisionLocalLxdInstance('configured-vm', {
        os: 'ubuntu-26.04',
        resources: { cpu: '4', memory: '8GiB', disk: '40GiB' },
        services: ['nodejs', 'docker'],
        aptPackages: ['ripgrep'],
    })

    const create = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')
    const body = create?.options?.body as { type: string; config: Record<string, string>; devices: Record<string, { pool: string; size: string }>; source: { alias: string } }
    expect(body.type).toBe('virtual-machine')
    expect(body.source.alias).toBe('26.04')
    expect(body.config['limits.cpu']).toBe('4')
    expect(body.config['limits.memory']).toBe('8GiB')
    expect(body.devices.root.size).toBe('40GiB')
    expect(body.devices.root.pool).toBe('test-pool')
    expect(body.config['security.nesting']).toBeUndefined()
    expect(body.config['security.syscalls.intercept.mknod']).toBeUndefined()
    expect(body.config['security.syscalls.intercept.setxattr']).toBeUndefined()
    expect(body.config['user.hanasand.setup_plan']).toMatch(/^[a-f0-9]{64}$/)
    expect(body.config['user.hanasand.setup_plan']).toBe(createHash('sha256').update(JSON.stringify({ os: 'ubuntu-26.04', resources: { cpu: '4', memory: '8GiB', disk: '40GiB' }, services: ['docker', 'nodejs'], aptPackages: ['ripgrep'] })).digest('hex'))
    expect(body.config['cloud-init.user-data']).toContain('https://nodejs.org/dist/')
    expect(body.config['cloud-init.user-data']).toContain('SHASUMS256.txt')
    expect(body.config['cloud-init.user-data']).toContain('apt_packages+=( \'ripgrep\' )')
})

test.serial('LXD uses a preloaded local image when one is available', async () => {
    cachedAliases.add('hanasand-ubuntu-24.04-vm')
    await provisionLocalLxdInstance('cached-vm', { os: 'ubuntu-24.04' })
    const source = (calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body as { source: Record<string, string> }).source
    expect(source).toEqual({ type: 'image', alias: 'hanasand-ubuntu-24.04-vm' })
})

test.serial('CS2 creation copies the installed VM snapshot when available', async () => {
    cs2SnapshotAvailable = true
    await provisionLocalLxdInstance('cached-cs2', {
        os: 'ubuntu-24.04', resources: { cpu: '4', memory: '8GiB', disk: '100GiB' }, services: ['game-cs2'],
    })
    const body = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body as {
        source: Record<string, unknown>; config: Record<string, string>
    }
    expect(body.source).toEqual({ type: 'copy', source: 'original-cs2/clean', instance_only: true })
    expect(body.config['cloud-init.user-data']).toContain('Counter-Strike 2')
})

test.serial('Kali requires its verified local VM image and disables Secure Boot', async () => {
    const options = { os: 'kali' as const, resources: { cpu: '4', memory: '8GiB', disk: '40GiB' } }
    await expect(provisionLocalLxdInstance('kali-vm', options)).rejects.toThrow('not cached on this host')
    cachedAliases.add('kali-vm')
    await provisionLocalLxdInstance('kali-vm', options)
    const body = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body as { type: string; source: Record<string, string>; config: Record<string, string> }
    expect(body.type).toBe('virtual-machine')
    expect(body.source).toEqual({ type: 'image', alias: 'kali-vm' })
    expect(body.config['security.secureboot']).toBe('false')
})

test.serial('NixOS uses the qualified image and applies selected services through its pinned flake', async () => {
    cachedAliases.add('nixos-26.05-vm')
    await provisionLocalLxdInstance('nixos-vm', {
        os: 'nixos-26.05', resources: { cpu: '2', memory: '4GiB', disk: '20GiB' },
        services: ['nginx'], aptPackages: ['ripgrep'],
    })
    const body = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body as {
        source: { alias: string }; config: Record<string, string>
    }
    expect(body.source).toEqual({ type: 'image', alias: 'nixos-26.05-vm' })
    expect(body.config['security.secureboot']).toBe('false')
    const exec = calls.find(call => call.path.endsWith('/exec'))?.options?.body as { command: string[] }
    expect(exec.command[2]).toContain('nixos-rebuild switch --flake /etc/nixos#hanasand-nixos-vm')
    expect(exec.command[2]).toContain('/etc/nixos/hanasand-services.nix')
    expect(calls.some(call => call.options?.method === 'PATCH'
        && JSON.stringify(call.options.body).includes('Running'))).toBe(true)
})

test('NixOS Node.js service follows the catalog LTS version', () => {
    const module = nixosSetupModule({ services: ['nodejs'], aptPackages: [], websiteHtml: '' })
    expect(module).toContain('pkgs."nodejs_24"')
})

test.serial('Rocky Linux uses its supported image alias and installs Docker and Nginx with DNF', async () => {
    await provisionLocalLxdInstance('rocky-vm', {
        os: 'rocky-9',
        resources: { cpu: '5', memory: '10GiB', disk: '40GiB' },
        services: ['docker', 'nginx', 'website'],
        websiteHtml: '<!doctype html><title>Hei</title>',
    })

    const body = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body as {
        config: Record<string, string>
        source: { server: string; alias: string }
    }
    expect(body.source).toMatchObject({ server: 'https://images.lxd.canonical.com', alias: 'rockylinux/9/cloud' })
    expect(body.config['limits.cpu']).toBe('5')
    expect(body.config['limits.memory']).toBe('10GiB')
    expect(body.config['cloud-init.user-data']).toContain('docker_rpm_release=rhel')
    expect(body.config['cloud-init.user-data']).toContain('docker_rpm_release=fedora')
    expect(body.config['cloud-init.user-data']).toContain('dnf install -y')
    expect(body.config['cloud-init.user-data']).toContain('/usr/share/nginx/html/index.html')
    expect(body.config['cloud-init.user-data']).toContain('if [[ \'true\' == \'true\' ]]')
})

test.serial('Fedora Server and AlmaLinux use published cloud image aliases', async () => {
    calls.length = 0
    created = undefined
    await provisionLocalLxdInstance('fedora-vm', { os: 'fedora-44', services: ['docker'] })
    const fedora = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body as { source: { server: string; alias: string } }
    expect(fedora.source).toMatchObject({ server: 'https://images.lxd.canonical.com', alias: 'fedora/44/cloud' })

    calls.length = 0
    created = undefined
    await provisionLocalLxdInstance('alma-vm', { os: 'almalinux-9', services: ['postgresql'] })
    const alma = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body as { source: { server: string; alias: string } }
    expect(alma.source).toMatchObject({ server: 'https://images.lxd.canonical.com', alias: 'almalinux/9/cloud' })
})

test.serial('CentOS Stream reuses its cached VM image alias', async () => {
    cachedAliases.add('centos-stream-10-vm')
    await provisionLocalLxdInstance('centos-vm', {
        os: 'centos-stream-10', resources: { cpu: '2', memory: '4GiB', disk: '20GiB' }, services: [],
    })
    const body = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body as {
        source: { type: string; alias: string }
    }
    expect(body.source).toEqual({ type: 'image', alias: 'centos-stream-10-vm' })
})

test.serial('LXD applies a valid custom CPU and memory allocation to the instance limits', async () => {
    await provisionLocalLxdInstance('custom-vm', {
        os: 'ubuntu-24.04',
        resources: { cpu: '32', memory: '128GiB', disk: '1024GiB' },
        services: [],
    })

    const body = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body as {
        config: Record<string, string>
        devices: Record<string, { size: string }>
    }
    expect(body.config['limits.cpu']).toBe('32')
    expect(body.config['limits.memory']).toBe('128GiB')
    expect(body.devices.root.size).toBe('1024GiB')
})

test.serial('empty AI package lists keep the existing setup hash stable', async () => {
    const options = { os: 'ubuntu-24.04' as const, resources: { cpu: '2' as const, memory: '4GiB' as const, disk: '20GiB' as const }, services: ['nodejs' as const, 'postgresql' as const] }
    const legacyHash = createHash('sha256').update(JSON.stringify({ ...options, services: [...options.services].sort() })).digest('hex')
    created = { name: 'configured-vm', status: 'Running', type: 'virtual-machine', config: { 'user.hanasand.setup_plan': legacyHash }, devices: {}, profiles: ['default'] }

    await provisionLocalLxdInstance('configured-vm', { ...options, aptPackages: [] })
    expect(calls.some(call => call.path === '/1.0/instances/configured-vm' && call.options?.method === 'PATCH')).toBe(false)
})

test.serial('an existing VM rejects a different provisioning plan instead of silently ignoring it', async () => {
    created = { name: 'configured-vm', status: 'Running', type: 'virtual-machine', config: { 'user.hanasand.setup_plan': 'old-plan' }, devices: {}, profiles: ['default'] }

    await expect(provisionLocalLxdInstance('configured-vm', { os: 'ubuntu-24.04', resources: { cpu: '1', memory: '2GiB', disk: '10GiB' }, services: [] }))
        .rejects.toThrow('different setup plan')
})

test.serial('an existing VM without setup metadata reports selected services as an error', async () => {
    created = { name: 'configured-vm', status: 'Running', type: 'virtual-machine', config: {}, devices: {}, profiles: ['default'] }
    const response = await provisionLocalLxdInstance('configured-vm', { services: ['nodejs'] }).catch(error => error as Error)

    expect(response.message).toContain('cannot apply the selected services')
    expect(calls.some(call => call.path === '/1.0/instances/configured-vm/state' && call.options?.method === 'PUT')).toBe(false)
    expect(calls.find(call => call.path === '/1.0/instances/configured-vm' && call.options?.method === 'PATCH')?.options?.body).toMatchObject({
        config: { 'user.hanasand.provisioning_state': expect.stringContaining('cannot apply the selected services') },
    })
})

test.serial('LXD refuses to reuse a legacy container as a VM and leaves it untouched', async () => {
    created = { name: 'hei2', status: 'Stopped', type: 'container', config: { 'user.hanasand.setup_plan': 'old-plan' }, devices: {}, profiles: ['default'] }

    await expect(provisionLocalLxdInstance('hei2', { os: 'rocky-9', services: ['docker', 'nginx', 'website'] }))
        .rejects.toThrow('existing LXD instance is a container, not a virtual machine')
    expect(calls.some(call => call.path === '/1.0/instances/hei2/state' && call.options?.method === 'PUT')).toBe(false)
    expect(calls.some(call => call.path === '/1.0/instances/hei2' && call.options?.method === 'PATCH')).toBe(false)
    expect(calls.some(call => call.path === '/1.0/instances' && call.options?.method === 'POST')).toBe(false)
})

test('existing VM start confirms host power without waiting for guest telemetry', async () => {
    const { startExistingVm } = await import('../../src/utils/vms/lxd.ts')
    created = { name: 'demo', status: 'Running' }
    await startExistingVm('demo', { name: 'demo', status: 'Stopped' })
    expect(calls.map(call => [call.options?.method || 'GET', call.path])).toEqual([
        ['PUT', '/1.0/instances/demo/state'],
        ['GET', '/1.0/operations/start/wait?timeout=30'],
        ['GET', '/1.0/instances/demo'],
    ])
    created.status = 'Stopped'
    await expect(startExistingVm('demo', { name: 'demo', status: 'Stopped' })).rejects.toThrow('running state')
})

test('existing VM start respects deletion markers and already running VMs', async () => {
    const { startExistingVm } = await import('../../src/utils/vms/lxd.ts')
    await startExistingVm('demo', { name: 'demo', status: 'Running' })
    const config = { 'user.hanasand.delete_after': 'scheduled' }
    await expect(startExistingVm('demo', { name: 'demo', config })).rejects.toThrow('Restore')
    expect(calls).toHaveLength(0)
})

test.serial('PureDarwin gets generated login credentials through its first-boot config disk', async () => {
    const options = { os: 'puredarwin' as const, resources: { cpu: '3', memory: '5GiB', disk: '25GiB' } }
    await expect(provisionLocalLxdInstance('pd-test', options)).rejects.toThrow('Inspur')
    darwinHost = 'inspur'
    try {
        await expect(provisionLocalLxdInstance('pd-test', options)).rejects.toThrow('unavailable')
        cachedAliases.add('hanasand-puredarwin-vm')
        await provisionLocalLxdInstance('pd-test', options)
        const body = calls.find(call => call.path === '/1.0/instances' && call.options?.method === 'POST')?.options?.body
        expect(body).toMatchObject({ source: { alias: 'hanasand-puredarwin-vm' },
            devices: { root: { 'io.bus': 'virtio-blk', size: '25GiB' }, config: { type: 'disk', source: 'cloud-init:config' } },
            config: { 'user.hanasand.desktop': 'argon', 'user.hanasand.lxd-agent': 'initializing', 'security.agent.metrics': 'true',
                'security.secureboot': 'false', 'limits.cpu': '0,1,2', 'limits.memory': '5GiB', 'user.hanasand.disk_login': 'pd-test' } })
        const guestConfig = (body as { config?: Record<string, string> }).config || {}
        const password = guestConfig['user.hanasand.sudo_password']
        expect(password).toMatch(/^[a-f0-9]{48}$/)
        expect(guestConfig['cloud-init.user-data']).toBe(`HANASAND-VM-BOOTSTRAP 1\npd-test\n${password}\n`)
        expect(calls.some(call => call.path === '/1.0/instances/pd-test/exec')).toBe(false)
    } finally { darwinHost = undefined }
})

test('PureDarwin without a guest agent matches only its own IPv4 lease', async () => {
    created = { status: 'Running', config: { 'user.hanasand.desktop': 'argon', 'volatile.eth0.hwaddr': '00:16:3E:00:00:AB' },
        expanded_devices: { eth0: { network: 'lxdbr0' } } }
    expect((await refreshLocalLxdDetails('pd-test')).device_eth0_ipv4_address).toBe('192.0.2.3')
})

test('Ubuntu without an IPv4 lease exposes its own IPv6 and shares the bridge lookup', async () => {
    const { networkLease } = await import('../../src/utils/vms/networkLease.ts')
    let requests = 0
    const load = async () => {
        requests++
        return [{ hwaddr: 'aa', address: 'fd42::1' }, { hwaddr: 'bb', address: '192.0.2.1' }]
    }
    const nic = (hwaddr: string) => ({ devices: { eth0: { network: 'testbr1', hwaddr } } })
    expect((await networkLease(nic('aa'), load)).ipv6).toBe('fd42::1')
    expect((await networkLease(nic('bb'), load)).ipv4).toBe('192.0.2.1')
    expect(requests).toBe(1)
})
