import { expect, mock, test } from 'bun:test'
import type { LxdRequestOptions, LxdResponse } from '../../src/utils/vms/lxdTransport.ts'

const fakeDatabaseQuery = async (...args: unknown[]) => {
    void args
    return { rows: [] as Record<string, unknown>[] }
}
mock.module('#db', () => ({
    default: fakeDatabaseQuery,
    withTransaction: async (callback: (query: typeof fakeDatabaseQuery) => unknown) => callback(fakeDatabaseQuery),
}))
mock.module('../../src/utils/monitoringIssues.ts', () => ({ recordMonitoringOutcome: async () => {} }))
const { exerciseDisposableInstance, publishVmLifecycleStatus, runVmLifecycleCheck, vmLifecycleMonitorIsConfigured } = await import('../../src/utils/vms/lifecycleMonitor.ts')

const safeSettings = {
    enabled: true,
    target: 'isolated-staging',
    socketPath: '/run/lxd-staging/unix.socket',
    project: 'hns-stage',
    imageServer: 'https://images.example.test/releases',
    imageAlias: 'ubuntu/24.04/desktop',
}

test('lifecycle monitor requires explicit isolated staging configuration', () => {
    expect(vmLifecycleMonitorIsConfigured({})).toBe(false)
    expect(vmLifecycleMonitorIsConfigured({
        VM_LIFECYCLE_MONITOR_ENABLED: 'true',
        VM_LIFECYCLE_MONITOR_TARGET: 'production',
        VM_LIFECYCLE_MONITOR_SOCKET_PATH: '/run/lxd-prod/unix.socket',
        VM_LIFECYCLE_MONITOR_IMAGE_SERVER: 'https://images.example.test/releases',
        VM_LIFECYCLE_MONITOR_IMAGE_ALIAS: 'ubuntu/24.04/desktop',
    })).toBe(false)
    expect(vmLifecycleMonitorIsConfigured({
        VM_LIFECYCLE_MONITOR_ENABLED: 'true',
        VM_LIFECYCLE_MONITOR_TARGET: 'isolated-staging',
        VM_LIFECYCLE_MONITOR_SOCKET_PATH: '/run/lxd-prod/unix.socket',
        VM_LIFECYCLE_MONITOR_IMAGE_SERVER: 'https://images.example.test/releases',
        VM_LIFECYCLE_MONITOR_IMAGE_ALIAS: 'ubuntu/24.04/desktop',
    })).toBe(false)
    expect(vmLifecycleMonitorIsConfigured({
        VM_LIFECYCLE_MONITOR_ENABLED: 'true',
        VM_LIFECYCLE_MONITOR_TARGET: 'isolated-staging',
        VM_LIFECYCLE_MONITOR_SOCKET_PATH: '/run/lxd-staging/unix.socket',
        VM_LIFECYCLE_MONITOR_PROJECT: 'hns-stage',
        VM_LIFECYCLE_MONITOR_IMAGE_SERVER: 'https://images.example.test/releases',
        VM_LIFECYCLE_MONITOR_IMAGE_ALIAS: 'ubuntu/24.04/desktop',
    })).toBe(true)
})

type Instance = { name?: string, type?: string, status?: string, config?: Record<string, string> }

function fakeLxd(options: { failAt?: string, failCleanup?: boolean, unrestrictedProject?: boolean, wrongNetwork?: boolean, missingRootPool?: boolean } = {}) {
    const calls: { path: string, method: string, action?: string, timeout?: number }[] = []
    let instance: Instance | null = null
    let running = false
    let patchSeen = false
    let rootPoolUsed: string | undefined
    let ephemeralSetting: boolean | undefined
    const request = async <T>(socketPath: string, path: string, requestOptions: LxdRequestOptions = {}) => {
        expect(socketPath).toBe(safeSettings.socketPath)
        const method = requestOptions.method || 'GET'
        const action = (requestOptions.body as { action?: string } | undefined)?.action
        calls.push({ path, method, ...(action ? { action } : {}), ...(requestOptions.timeout ? { timeout: requestOptions.timeout } : {}) })
        if (options.failAt === path) throw new Error(`injected failure at ${path}`)
        let response: LxdResponse<unknown>
        const resourcePath = new URL(path, 'http://lxd').pathname
        if (resourcePath === '/1.0/projects/hns-stage') {
            response = {
                status_code: 200,
                status: 'Success',
                metadata: {
                    name: 'hns-stage',
                    config: {
                        restricted: options.unrestrictedProject ? 'false' : 'true',
                        'restricted.networks.access': options.wrongNetwork ? 'lxdbr0' : 'hanai-stage0',
                        'limits.instances': '2',
                        'limits.virtual-machines': '2',
                    },
                },
            }
        } else if (resourcePath === '/1.0/profiles/default') {
            response = {
                status_code: 200,
                status: 'Success',
                metadata: {
                    name: 'default',
                    devices: { root: { type: 'disk', path: '/', ...(!options.missingRootPool ? { pool: 'default' } : {}) } },
                },
            }
        } else if (resourcePath === '/1.0/instances' && method === 'POST') {
            const body = requestOptions.body as { name: string, type: string, ephemeral?: boolean, devices: { root: { pool?: string } }, config: Record<string, string> }
            rootPoolUsed = body.devices.root.pool
            ephemeralSetting = body.ephemeral
            instance = { name: body.name, type: body.type, status: 'Stopped', config: { ...body.config } }
            response = { status_code: 202, status: 'Accepted', metadata: {}, operation: '/1.0/operations/create' }
        } else if (resourcePath === '/1.0/instances' && path.includes('recursion=1')) {
            response = { status_code: 200, status: 'Success', metadata: instance ? [instance] : [] }
        } else if (resourcePath.startsWith('/1.0/operations/')) {
            response = { status_code: 200, status: 'Success', metadata: { status_code: 200 } }
        } else if (resourcePath.endsWith('/state') && method === 'PUT') {
            running = (requestOptions.body as { action: string }).action === 'start'
            if (instance) instance.status = running ? 'Running' : 'Stopped'
            response = { status_code: 202, status: 'Accepted', metadata: {}, operation: `/1.0/operations/${running ? 'start' : 'stop'}` }
        } else if (resourcePath.endsWith('/state')) {
            if (options.failAt === 'running-state' && running) {
                response = { status_code: 200, status: 'Success', metadata: { status: 'Starting' } }
            } else {
                response = { status_code: 200, status: 'Success', metadata: { status: running ? 'Running' : 'Stopped' } }
            }
        } else if (resourcePath.includes('/instances/') && method === 'PATCH') {
            patchSeen = true
            const body = requestOptions.body as { config: Record<string, string> }
            if (instance) instance.config = { ...instance.config, ...body.config }
            response = { status_code: 202, status: 'Accepted', metadata: {}, operation: '/1.0/operations/config' }
        } else if (resourcePath.includes('/instances/') && method === 'DELETE') {
            if (options.failCleanup) response = { status_code: 500, status: 'Failure', error: 'cleanup denied', metadata: {} }
            else {
                instance = null
                running = false
                response = { status_code: 202, status: 'Accepted', metadata: {}, operation: '/1.0/operations/delete' }
            }
        } else if (resourcePath.includes('/instances/') && instance) {
            response = { status_code: 200, status: 'Success', metadata: instance }
        } else {
            response = { status_code: 404, status: 'Failure', error: 'not found', metadata: {} }
        }
        return response as LxdResponse<T>
    }
    return { calls, request, wasPatched: () => patchSeen, rootPoolUsed: () => rootPoolUsed, ephemeralSetting: () => ephemeralSetting }
}

test('staging probe exercises the virtual machine lifecycle and removes its disposable VM', async () => {
    const lxd = fakeLxd()
    await exerciseDisposableInstance(safeSettings, lxd.request)

    expect(lxd.calls.find(call => call.path.startsWith('/1.0/instances?project=hns-stage') && call.method === 'POST')).toBeDefined()
    expect(lxd.wasPatched()).toBe(true)
    expect(lxd.calls.some(call => new URL(call.path, 'http://lxd').pathname.endsWith('/state') && call.method === 'PUT')).toBe(true)
    expect(lxd.calls.filter(call => call.action).map(call => call.action)).toEqual(['start', 'stop'])
    expect(lxd.calls.some(call => call.method === 'DELETE')).toBe(true)
    expect(lxd.rootPoolUsed()).toBe('default')
    expect(lxd.ephemeralSetting()).not.toBe(true)
    expect(lxd.calls.some(call => call.path === '/1.0/profiles/default?project=hns-stage')).toBe(true)
    expect(lxd.calls.find(call => call.path.includes('/operations/create/wait?timeout=600'))).toMatchObject({ timeout: 610000 })
    expect(lxd.calls.at(-1)).toEqual({ path: '/1.0/instances?recursion=1&project=hns-stage', method: 'GET' })
    expect(lxd.calls.every(call => call.path === '/1.0/projects/hns-stage' || call.path.includes('project=hns-stage'))).toBe(true)
})

test('staging probe refuses to create a VM when its project profile has no root storage pool', async () => {
    const lxd = fakeLxd({ missingRootPool: true })
    await expect(exerciseDisposableInstance(safeSettings, lxd.request)).rejects.toThrow('default profile must define a root storage pool')
    expect(lxd.calls.some(call => call.method === 'POST')).toBe(false)
})

test('a failed VM state check records failure and stops then deletes the disposable VM', async () => {
    const lxd = fakeLxd({ failAt: 'running-state' })
    const waits: number[] = []
    const observations: { status: string, message: string }[] = []
    const published: { status: string, message: string }[] = []
    await expect(runVmLifecycleCheck({
        settings: safeSettings,
        request: lxd.request,
        wait: async ms => { waits.push(ms) },
        now: () => 1_800_000_000_000,
        record: async (_service, _name, result) => { observations.push(result) },
        publish: async result => { published.push(result) },
    })).rejects.toThrow('did not reach Running')

    expect(observations).toHaveLength(1)
    expect(observations[0].status).toBe('down')
    expect(published).toEqual([expect.objectContaining({ status: 'down' })])
    expect(lxd.calls.some(call => new URL(call.path, 'http://lxd').pathname.endsWith('/state') && call.method === 'PUT')).toBe(true)
    expect(lxd.calls.filter(call => call.action).map(call => call.action)).toEqual(Array(5).fill(['start', 'stop']).flat())
    expect(lxd.calls.filter(call => call.method === 'DELETE')).toHaveLength(5)
    expect(waits).toEqual([5000, 5000, 5000, 5000])
    expect(lxd.calls.at(-1)?.path).toBe('/1.0/instances?recursion=1&project=hns-stage')
})

test('a fresh VM passes after cleanup and only the recovered result is published', async () => {
    const first = fakeLxd({ failAt: 'running-state' })
    const second = fakeLxd()
    let current = first
    const results: string[] = []
    await runVmLifecycleCheck({
        settings: safeSettings,
        request: (socket, path, options) => current.request(socket, path, options),
        wait: async ms => {
            expect(ms).toBe(5000)
            expect(first.calls.at(-1)?.path).toBe('/1.0/instances?recursion=1&project=hns-stage')
            current = second
        },
        record: async (_service, _name, row) => { results.push(row.status) },
        publish: async row => { results.push(row.status) },
    })
    expect(results).toEqual(['up', 'up'])
    expect(second.calls.filter(call => call.method === 'DELETE')).toHaveLength(1)
})

test('unconfirmed cleanup prevents creating another disposable VM', async () => {
    const lxd = fakeLxd({ failAt: 'running-state', failCleanup: true })
    await expect(runVmLifecycleCheck({
        settings: safeSettings, request: lxd.request,
        wait: async () => { throw new Error('unexpected retry') },
        record: async () => {}, publish: async () => {},
    })).rejects.toThrow('Cleanup also failed')
    expect(lxd.calls.filter(call => call.method === 'POST')).toHaveLength(1)
})

test('cleanup failure is reported alongside the lifecycle failure', async () => {
    const lxd = fakeLxd({ failAt: 'running-state', failCleanup: true })
    await expect(exerciseDisposableInstance(safeSettings, lxd.request)).rejects.toThrow('Cleanup also failed: LXD cleanup delete failed')
    expect(lxd.calls.some(call => call.method === 'DELETE')).toBe(true)
})

test('without an isolated staging target the monitor reports no data and makes no LXD request', async () => {
    const lxd = fakeLxd()
    const observations: { status: string, message: string }[] = []
    const published: { status: string, message: string }[] = []
    const result = await runVmLifecycleCheck({
        settings: { ...safeSettings, enabled: false },
        request: lxd.request,
        now: () => 1_800_000_000_000,
        record: async (_service, _name, observation) => { observations.push(observation) },
        publish: async observation => { published.push(observation) },
    })

    expect(result.status).toBe('no-data')
    expect(observations).toEqual([expect.objectContaining({ status: 'degraded', message: expect.stringContaining('has no data') })])
    expect(published).toEqual([expect.objectContaining({ status: 'degraded' })])
    expect(lxd.calls).toEqual([])
})

test('successful lifecycle checks publish only a generic aggregate result', async () => {
    const lxd = fakeLxd()
    const published: { status: string, message: string }[] = []
    const result = await runVmLifecycleCheck({
        settings: safeSettings,
        request: lxd.request,
        now: () => 1_800_000_000_000,
        record: async () => {},
        publish: async observation => { published.push(observation) },
    })

    expect(result.status).toBe('up')
    expect(published).toEqual([expect.objectContaining({ status: 'up' })])
})

test('public VM lifecycle ingest uses the dedicated token and never sends VM diagnostics', async () => {
    let request: { url: string, init?: RequestInit } | undefined
    await publishVmLifecycleStatus({
        status: 'down', checkedAt: '2026-10-24T00:00:00.000Z', latencyMs: 9,
        message: 'private VM name and host details',
    }, async (url, init) => {
        request = { url: String(url), init }
        return new Response(null, { status: 202 })
    }, { PUBLIC_STATUS_INGEST_URL: 'https://status.example.test/api/monitoring/ingest', PUBLIC_STATUS_INGEST_TOKEN: 'test-only-token' })

    expect(request?.url).toBe('https://status.example.test/api/monitoring/ingest')
    expect(request?.init?.method).toBe('POST')
    expect(new Headers(request?.init?.headers).get('authorization')).toBe('Bearer test-only-token')
    expect(JSON.parse(String(request?.init?.body))).toEqual({
        service: 'virtual-machines', check_name: 'Disposable staging VM lifecycle', status: 'down',
        checked_at: '2026-10-24T00:00:00.000Z', latency_ms: 9,
        message: 'Virtual machine lifecycle needs attention.',
    })
    expect(String(request?.init?.body)).not.toMatch(/private VM name|host details|test-only-token/)
})

test('public VM lifecycle reporting is a no-op when no dedicated ingest token is configured', async () => {
    let sent = false
    await publishVmLifecycleStatus({
        status: 'up', checkedAt: '2026-10-24T00:00:00.000Z', latencyMs: 1, message: 'private details',
    }, async () => { sent = true; return new Response(null, { status: 202 }) }, {})

    expect(sent).toBe(false)
})

test('default LXD project is rejected even when probe functions are called directly', async () => {
    const productionSettings = { ...safeSettings, project: 'default' }
    const lxd = fakeLxd()
    const observations: { status: string, message: string }[] = []

    expect(vmLifecycleMonitorIsConfigured({
        VM_LIFECYCLE_MONITOR_ENABLED: 'true',
        VM_LIFECYCLE_MONITOR_TARGET: 'isolated-staging',
        VM_LIFECYCLE_MONITOR_SOCKET_PATH: productionSettings.socketPath,
        VM_LIFECYCLE_MONITOR_PROJECT: 'default',
        VM_LIFECYCLE_MONITOR_IMAGE_SERVER: safeSettings.imageServer,
        VM_LIFECYCLE_MONITOR_IMAGE_ALIAS: safeSettings.imageAlias,
    })).toBe(false)
    const result = await runVmLifecycleCheck({
        settings: productionSettings,
        request: lxd.request,
        record: async (_service, _name, observation) => { observations.push(observation) },
    })

    expect(result.status).toBe('no-data')
    expect(observations[0].status).toBe('degraded')
    expect(lxd.calls).toEqual([])
    await expect(exerciseDisposableInstance(productionSettings, lxd.request)).rejects.toThrow('explicitly enabled isolated staging')
    expect(lxd.calls).toEqual([])
})

test('an hns-stage project without restrictions or quotas is rejected before any instance request', async () => {
    const lxd = fakeLxd({ unrestrictedProject: true })
    await expect(exerciseDisposableInstance(safeSettings, lxd.request)).rejects.toThrow('must be restricted, network-limited, and quota-limited')

    expect(lxd.calls).toEqual([{ path: '/1.0/projects/hns-stage', method: 'GET' }])
})

test('an hns-stage project with a non-staging network is rejected before any instance request', async () => {
    const lxd = fakeLxd({ wrongNetwork: true })
    await expect(exerciseDisposableInstance(safeSettings, lxd.request)).rejects.toThrow('must be restricted, network-limited, and quota-limited')

    expect(lxd.calls).toEqual([{ path: '/1.0/projects/hns-stage', method: 'GET' }])
})

test.each([null, 'default', 'hanasand-vm-stage-candidate', 'other-project'])(
    'unscoped, default, or unapproved LXD project %s cannot issue lifecycle requests',
    async project => {
        const settings = { ...safeSettings, project }
        const lxd = fakeLxd()
        const observations: { status: string, message: string }[] = []

        expect(vmLifecycleMonitorIsConfigured({
            VM_LIFECYCLE_MONITOR_ENABLED: 'true',
            VM_LIFECYCLE_MONITOR_TARGET: 'isolated-staging',
            VM_LIFECYCLE_MONITOR_SOCKET_PATH: safeSettings.socketPath,
            ...(project ? { VM_LIFECYCLE_MONITOR_PROJECT: project } : {}),
            VM_LIFECYCLE_MONITOR_IMAGE_SERVER: safeSettings.imageServer,
            VM_LIFECYCLE_MONITOR_IMAGE_ALIAS: safeSettings.imageAlias,
        })).toBe(false)
        const result = await runVmLifecycleCheck({
            settings,
            request: lxd.request,
            record: async (_service, _name, observation) => { observations.push(observation) },
        })

        expect(result.status).toBe('no-data')
        expect(observations[0].status).toBe('degraded')
        expect(lxd.calls).toEqual([])
        await expect(exerciseDisposableInstance(settings, lxd.request)).rejects.toThrow('explicitly enabled isolated staging')
        expect(lxd.calls).toEqual([])
    },
)
