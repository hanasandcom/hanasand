import { setTimeout as delay } from 'node:timers/promises'
import { randomUUID } from 'node:crypto'
import { requestLxdJson, type LxdRequestOptions, type LxdResponse } from './lxdTransport.ts'
import { recordServiceCheckCase } from '../status/serviceCheckCase.ts'

export const VM_LIFECYCLE_MONITOR_JOB_ID = 'api-vm-lifecycle-monitor'
export const VM_LIFECYCLE_MONITOR_CHECK = 'Disposable staging VM lifecycle'
const publicStatusIngestUrl = process.env.PUBLIC_STATUS_INGEST_URL || 'https://status.hanasand.com/api/monitoring/ingest'
const MONITOR_INTERVAL_MS = 6 * 60 * 60 * 1000
const RESOURCE_LIMITS = { cpu: '1', memory: '2GiB', disk: '10GiB' }
const ISOLATED_STAGING_PROJECT = 'hns-stage'
const VM_CREATE_OPERATION_TIMEOUT_SECONDS = 600
const ISOLATED_STAGING_NETWORK = 'hanai-stage0'

type LxdRequest = <T>(socketPath: string, path: string, options?: LxdRequestOptions) => Promise<LxdResponse<T>>
type MonitorConfig = { enabled: boolean, target: string | null, socketPath: string | null, project: string | null, imageServer: string | null, imageAlias: string | null }
type Instance = { name?: string, type?: string, status?: string, created_at?: string, config?: Record<string, string> }
type LxdProject = { name?: string, config?: Record<string, string> }
type LxdProfile = { name?: string, devices?: Record<string, Record<string, string>> }
type OperationResult = { err?: string, status_code?: number }

class ProbeCleanupError extends Error {}

let nextRunAt = 0
let activeRun: Promise<unknown> | null = null

export function vmLifecycleMonitorConfig(env: NodeJS.ProcessEnv = process.env): MonitorConfig {
    return {
        enabled: env.VM_LIFECYCLE_MONITOR_ENABLED === 'true',
        target: env.VM_LIFECYCLE_MONITOR_TARGET || null,
        socketPath: env.VM_LIFECYCLE_MONITOR_SOCKET_PATH || null,
        project: env.VM_LIFECYCLE_MONITOR_PROJECT || null,
        imageServer: env.VM_LIFECYCLE_MONITOR_IMAGE_SERVER || null,
        imageAlias: env.VM_LIFECYCLE_MONITOR_IMAGE_ALIAS || null,
    }
}

export async function monitorVmLifecycle(options: {
    settings?: MonitorConfig
    request?: LxdRequest
    record?: typeof recordServiceCheckCase
    now?: () => number
    force?: boolean
} = {}) {
    if (activeRun) return activeRun
    const now = options.now || Date.now
    if (!options.force && now() < nextRunAt) return { status: 'skipped', nextRunAt: new Date(nextRunAt).toISOString() }
    activeRun = runVmLifecycleCheck(options).finally(() => { activeRun = null })
    try {
        const result = await activeRun
        nextRunAt = now() + MONITOR_INTERVAL_MS
        return result
    } catch (error) {
        nextRunAt = now() + MONITOR_INTERVAL_MS
        throw error
    }
}

export async function runVmLifecycleCheck(options: {
    settings?: MonitorConfig
    request?: LxdRequest
    record?: typeof recordServiceCheckCase
    publish?: typeof publishVmLifecycleStatus
    wait?: (ms: number) => Promise<void>
    now?: () => number
}) {
    const now = options.now || Date.now
    const wait = options.wait || delay
    const settings = options.settings || vmLifecycleMonitorConfig()
    const request = options.request || requestLxdJson
    const record = options.record || recordServiceCheckCase
    const publish = options.publish || publishVmLifecycleStatus

    if (!isSafeTarget(settings)) {
        const message = 'Missing isolated staging LXD configuration. VM lifecycle verification has no data.'
        const result = { status: 'degraded' as const, checkedAt: new Date(now()).toISOString(), latencyMs: 0, message }
        await record('virtual-machines', VM_LIFECYCLE_MONITOR_CHECK, result)
        await publish(result)
        return { status: 'no-data', message }
    }

    let startedAt = now()
    let lifecycleError: unknown
    let passed = false
    for (let attempt = 1; attempt <= 5; attempt++) {
        startedAt = now()
        try {
            await exerciseDisposableInstance(settings, request)
            passed = true
            break
        } catch (error) {
            lifecycleError = error
            // Never create another VM while the previous instance may still exist.
            if (error instanceof ProbeCleanupError || attempt === 5) break
            await wait(5_000)
        }
    }
    const finishedAt = now()
    const checkedAt = new Date(finishedAt).toISOString()
    const latencyMs = Math.max(0, finishedAt - startedAt)
    if (!passed) {
        const message = `Disposable staging VM lifecycle failed: ${lifecycleError instanceof Error ? lifecycleError.message : 'LXD request failed.'}`
        try {
            const result = { status: 'down' as const, checkedAt, latencyMs, message }
            await record('virtual-machines', VM_LIFECYCLE_MONITOR_CHECK, result)
            await publish(result)
        } catch (recordError) {
            throw new Error(`${message} Monitoring could not save or publish this result.`, { cause: recordError })
        }
        throw lifecycleError
    }
    const message = 'Disposable staging VM lifecycle passed: create, inspect, update configuration, start, stop, and delete all succeeded.'
    const result = { status: 'up' as const, checkedAt, latencyMs, message }
    await record('virtual-machines', VM_LIFECYCLE_MONITOR_CHECK, result)
    await publish(result)
    return { status: 'up', message }
}

export async function publishVmLifecycleStatus(result: { status: 'up' | 'degraded' | 'down', checkedAt: string, latencyMs: number, message: string }, send: typeof fetch = fetch, env: NodeJS.ProcessEnv = process.env) {
    const token = env.PUBLIC_STATUS_INGEST_TOKEN
    if (!token) return
    const response = await send(env.PUBLIC_STATUS_INGEST_URL || publicStatusIngestUrl, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({
            service: 'virtual-machines',
            check_name: VM_LIFECYCLE_MONITOR_CHECK,
            status: result.status,
            checked_at: result.checkedAt,
            latency_ms: result.latencyMs,
            message: result.status === 'up' ? 'Virtual machine lifecycle is operating normally.' : 'Virtual machine lifecycle needs attention.',
        }),
        cache: 'no-store',
        signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw new Error(`Public VM lifecycle status ingest failed with HTTP ${response.status}.`)
}

function isSafeTarget(settings: MonitorConfig) {
    return settings.enabled
        && settings.target === 'isolated-staging'
        && settings.project === ISOLATED_STAGING_PROJECT
        && Boolean(settings.socketPath && settings.imageServer && settings.imageAlias)
}

export function vmLifecycleMonitorIsConfigured(env: NodeJS.ProcessEnv = process.env) {
    return isSafeTarget(vmLifecycleMonitorConfig(env))
}

export async function exerciseDisposableInstance(settings: MonitorConfig, request: LxdRequest = requestLxdJson) {
    if (!isSafeTarget(settings) || !settings.socketPath || !settings.imageServer || !settings.imageAlias) {
        throw new Error('Lifecycle probes require an explicitly enabled isolated staging LXD target.')
    }

    const name = `hanasand-vm-monitor-${randomUUID().slice(0, 12)}`
    const marker = `hanasand-vm-lifecycle-${randomUUID()}`
    let createSubmitted = false
    let createResponse: LxdResponse<unknown> | null = null
    let primaryError: unknown
    try {
        const rootDiskPool = await assertRestrictedStagingProject(settings.socketPath, settings.project, request)
        await reclaimInterruptedProbes(settings.socketPath, settings.project, request)
        createSubmitted = true
        const created = await request(settings.socketPath, scopedPath('/1.0/instances', settings.project), {
            method: 'POST',
            body: {
                name,
                type: 'virtual-machine',
                profiles: ['default'],
                devices: { root: { type: 'disk', path: '/', pool: rootDiskPool, size: RESOURCE_LIMITS.disk } },
                config: { 'limits.cpu': RESOURCE_LIMITS.cpu, 'limits.memory': RESOURCE_LIMITS.memory, 'user.hanasand.disposable_probe': name },
                source: { type: 'image', mode: 'pull', server: settings.imageServer, protocol: 'simplestreams', alias: settings.imageAlias },
            },
        })
        createResponse = created
        await finishOperation(request, settings.socketPath, settings.project, created, 'create', VM_CREATE_OPERATION_TIMEOUT_SECONDS)

        const inspected = await checkedRequest<Instance>(request, settings.socketPath, scopedPath(`/1.0/instances/${encodeURIComponent(name)}`, settings.project))
        if (inspected.name !== name || inspected.type !== 'virtual-machine') throw new Error('LXD returned an unexpected VM identity or type.')

        const updated = await request(settings.socketPath, scopedPath(`/1.0/instances/${encodeURIComponent(name)}`, settings.project), {
            method: 'PATCH', body: { config: { 'user.hanasand.lifecycle_monitor': marker } },
        })
        await finishOperation(request, settings.socketPath, settings.project, updated, 'configuration update')
        const managed = await checkedRequest<Instance>(request, settings.socketPath, scopedPath(`/1.0/instances/${encodeURIComponent(name)}`, settings.project))
        if (managed.config?.['user.hanasand.lifecycle_monitor'] !== marker) throw new Error('LXD did not retain the lifecycle probe configuration update.')

        const started = await request(settings.socketPath, scopedPath(`/1.0/instances/${encodeURIComponent(name)}/state`, settings.project), {
            method: 'PUT', body: { action: 'start', timeout: 60, force: true },
        })
        await finishOperation(request, settings.socketPath, settings.project, started, 'start')
        const state = await checkedRequest<{ status?: string }>(request, settings.socketPath, scopedPath(`/1.0/instances/${encodeURIComponent(name)}/state`, settings.project))
        if (state.status?.toLowerCase() !== 'running') throw new Error(`VM did not reach Running (reported ${state.status || 'no state'}).`)

        const stopped = await request(settings.socketPath, scopedPath(`/1.0/instances/${encodeURIComponent(name)}/state`, settings.project), {
            method: 'PUT', body: { action: 'stop', timeout: 60, force: true },
        })
        await finishOperation(request, settings.socketPath, settings.project, stopped, 'stop')
        const stoppedInstance = await checkedRequest<Instance>(request, settings.socketPath, scopedPath(`/1.0/instances/${encodeURIComponent(name)}`, settings.project))
        if (stoppedInstance.status?.toLowerCase() !== 'stopped') throw new Error(`VM did not reach Stopped (reported ${stoppedInstance.status || 'no state'}).`)
    } catch (error) {
        primaryError = error
    }

    if (createSubmitted) {
        try {
            // If a slow image unpack outlived the create wait, let that scoped operation
            // settle before inspecting or deleting its instance. LXD rejects deletion
            // while an instance is busy with its create operation.
            if (createResponse?.operation) {
                await finishOperation(request, settings.socketPath, settings.project, createResponse, 'cleanup create', VM_CREATE_OPERATION_TIMEOUT_SECONDS).catch(() => {})
            }
            const existing = await request(settings.socketPath, scopedPath(`/1.0/instances/${encodeURIComponent(name)}`, settings.project)).catch(() => null)
            if (existing?.status_code === 200 && (existing.metadata as Instance).config?.['user.hanasand.disposable_probe'] === name) {
                await removeProbe(settings.socketPath, settings.project, request, name, existing.metadata as Instance)
            }
            const inventory = await checkedRequest<Array<Instance>>(request, settings.socketPath, scopedPath('/1.0/instances?recursion=1', settings.project))
            if (inventory.some(instance => instance.name === name)) throw new Error('Disposable VM remained after deletion.')
        } catch (cleanupError) {
            const reason = cleanupError instanceof Error ? cleanupError.message : 'LXD cleanup request failed.'
            if (primaryError) throw new ProbeCleanupError(`${primaryError instanceof Error ? primaryError.message : 'Lifecycle probe failed.'} Cleanup also failed: ${reason}`, { cause: cleanupError })
            throw new ProbeCleanupError(`Lifecycle probe succeeded but cleanup failed: ${reason}`, { cause: cleanupError })
        }
    }
    if (primaryError) throw primaryError
}

// A process restart can interrupt creation before the configuration update or cleanup.
// One hour exceeds both create waits and the bounded state operations combined.
async function reclaimInterruptedProbes(socketPath: string, project: string | null, request: LxdRequest) {
    const inventory = await checkedRequest<Instance[]>(request, socketPath, scopedPath('/1.0/instances?recursion=1', project))
    for (const vm of inventory) {
        if (vm.type !== 'virtual-machine' || !vm.name || !/^hanasand-vm-monitor-[a-f0-9]{8}-[a-f0-9]{3}$/.test(vm.name)) continue
        if (vm.config?.['user.hanasand.disposable_probe'] !== vm.name || !vm.created_at) continue
        if (Date.parse(vm.created_at) < Date.now() - 3_600_000) await removeProbe(socketPath, project, request, vm.name, vm)
    }
}

async function removeProbe(socketPath: string, project: string | null, request: LxdRequest, name: string, vm: Instance) {
    const path = `/1.0/instances/${encodeURIComponent(name)}`
    if (vm.status?.toLowerCase() === 'running') {
        const stopped = await request(socketPath, scopedPath(`${path}/state`, project), {
            method: 'PUT', body: { action: 'stop', timeout: 60, force: true },
        })
        await finishOperation(request, socketPath, project, stopped, 'cleanup stop')
    }
    const deleted = await request(socketPath, scopedPath(path, project), { method: 'DELETE' })
    await finishOperation(request, socketPath, project, deleted, 'cleanup delete')
}

async function assertRestrictedStagingProject(socketPath: string, project: string | null, request: LxdRequest) {
    if (project !== ISOLATED_STAGING_PROJECT) throw new Error('Lifecycle probe requires the explicitly allowlisted hns-stage LXD project.')
    const result = await checkedRequest<LxdProject>(request, socketPath, `/1.0/projects/${encodeURIComponent(project)}`)
    const config = result.config || {}
    const instanceLimit = Number(config['limits.instances'])
    const vmLimit = Number(config['limits.virtual-machines'])
    const allowedNetworks = (config['restricted.networks.access'] || '').split(',').map(network => network.trim()).filter(Boolean)
    if (result.name !== project
        || config.restricted !== 'true'
        || allowedNetworks.length !== 1 || allowedNetworks[0] !== ISOLATED_STAGING_NETWORK
        || !Number.isInteger(instanceLimit) || instanceLimit < 1
        || !Number.isInteger(vmLimit) || vmLimit < 1) {
        throw new Error('LXD hns-stage must be restricted, network-limited, and quota-limited before lifecycle probes run.')
    }
    const profile = await checkedRequest<LxdProfile>(request, socketPath, scopedPath('/1.0/profiles/default', project))
    const rootDiskPool = profile.devices?.root?.pool?.trim()
    if (profile.name !== 'default' || !rootDiskPool) {
        throw new Error('LXD hns-stage default profile must define a root storage pool before lifecycle probes run.')
    }
    return rootDiskPool
}

async function finishOperation(request: LxdRequest, socketPath: string, project: string | null, response: LxdResponse<unknown>, label: string, timeoutSeconds = 120) {
    if (!response.operation) {
        if (response.status_code < 200 || response.status_code >= 300) throw new Error(`LXD ${label} failed: ${response.error || response.status_code}.`)
        return
    }
    const operationPath = response.operation.includes('/1.0/operations/')
        ? response.operation
        : `/1.0/operations/${encodeURIComponent(response.operation)}`
    const completed = await checkedRequest<OperationResult>(request, socketPath, scopedPath(`${operationPath}/wait?timeout=${timeoutSeconds}`, project), { timeout: (timeoutSeconds + 10) * 1000 })
    if (completed.err || (completed.status_code !== undefined && completed.status_code !== 200)) {
        throw new Error(`LXD ${label} failed${completed.err ? `: ${completed.err}` : '.'}`)
    }
}

function scopedPath(path: string, project: string | null) {
    if (project !== ISOLATED_STAGING_PROJECT) throw new Error('Lifecycle probe requires the explicitly allowlisted hns-stage LXD project.')
    const [pathname, query = ''] = path.split('?', 2)
    const params = new URLSearchParams(query)
    params.set('project', project)
    return `${pathname}?${params.toString()}`
}

async function checkedRequest<T>(request: LxdRequest, socketPath: string, path: string, options?: LxdRequestOptions) {
    const response = await request<T>(socketPath, path, options)
    if (response.status_code < 200 || response.status_code >= 300) {
        throw new Error(response.error || `LXD returned status ${response.status_code} for ${path}.`)
    }
    return response.metadata
}
