import { physicalName, publicInstances } from './nginxInstances.ts'
import config from '#constants'
import { internalHostFetch } from './hostTransport.ts'
import { getLocalLxdInstance, lxdProjectPath, updateLocalLxdConfig } from './lxd.ts'
import { getLocalProvisionState } from './localProvisionState.ts'

type Vm = { config_image_os?: string; created?: string | Date | null; device_eth0_ipv4_address?: string; name: string; primary_host?: string | null; deleted_at?: string | Date | null; status?: string; last_checked?: string | Date | null }
type State = { status: string; status_reason?: string; instance_missing?: true }
type LocalInstance = Partial<import('./lxdDetails.ts').LxdInstance>
const checks = new Map<string, { expires: number; result: Promise<State> }>()
let localInventory: { expires: number; result: Promise<Map<string, State>> } | undefined
const provisioningConfigKey = 'user.hanasand.provisioning_state'
const missingSetupStatusReason = 'VM startup finished without reporting whether the selected services were installed. Contact Support if the problem persists.'
const cloudInitSetupFailureReason = 'VM setup failed during cloud-init. Contact Support if the problem persists.'
const waitingForHostSetupStatusReason = 'Waiting for the VM host to confirm service setup.'
const missingHostVmStatusReason = 'VM could not be found on its host. Contact Support if the problem persists.'
const missingInstance: State = { status: 'Error', status_reason: missingHostVmStatusReason, instance_missing: true }
const vmStartupGraceMs = 2 * 60_000

export function invalidateLiveVmStatus(name: string) {
    for (const key of checks.keys()) if (key.endsWith(':' + name)) checks.delete(key)
    localInventory = undefined
}

export async function localVmStatus(name: string, statusOptions: { allowHostWorkerProbe?: boolean } = {}): Promise<State> {
    const options: RequestInit & { unix: string } = { unix: config.lxd_socket_path, signal: AbortSignal.timeout(1500) }
    const statePath = lxdProjectPath(`/1.0/instances/${encodeURIComponent(await physicalName(name))}/state`, config.lxd_project)
    const response = await fetch(`http://localhost${statePath}`, options)
    if (response.status === 404) return missingInstance
    if (!response.ok) throw new Error('VM host is not responding.')
    const body = await response.json() as { metadata?: State }
    if (!body.metadata?.status) throw new Error('VM host did not report a state.')
    if (body.metadata.status.toLowerCase() === 'frozen') return body.metadata
    if (body.metadata.status.toLowerCase() !== 'running') {
        // A failed cloud-init run can leave a stale `Running` marker. Preserve
        // the power state unless the guest's own result proves setup failed.
        const instance = await getLocalLxdInstance(name)
        if (!instance.config?.['user.hanasand.setup_plan']) return body.metadata
        const setupPath = await guestFilePath(name, '/var/lib/hanasand-vm-setup/status')
        const setupOptions: RequestInit & { unix: string } = { unix: config.lxd_socket_path, signal: AbortSignal.timeout(1500) }
        const setupResponse = await fetch(`http://localhost${setupPath}`, setupOptions).catch(() => null)
        const rawState = setupResponse?.ok ? await setupResponse.text().catch(() => '') : ''
        const [setupStatus] = rawState.trim().split('\t')
        const persisted = instance.config['user.hanasand.provisioning_state']
        const pending = persisted ? parsePersistedSetupState(persisted) : undefined
        if (pending?.status.toLowerCase() === 'provisioning' && setupStatus !== 'Running') {
            // LXD can briefly report Stopped while a newly created VM crosses
            // its first boot. Do not turn that transient power state into a
            // permanent setup error while cloud-init is still starting.
            const lastBoot = Math.max(Date.parse(instance.last_used_at || '') || 0, Date.parse(instance.created_at || '') || 0)
            if (lastBoot && Date.now() - lastBoot < vmStartupGraceMs) {
                return { status: 'Provisioning', status_reason: 'Waiting for the VM to finish starting.' }
            }
            const state = { status: 'Error', status_reason: 'The VM stopped before setup completed. Start it again or contact Support.' }
            await updateLocalLxdConfig(name, { 'user.hanasand.provisioning_state': JSON.stringify(state) }).catch(() => {})
            return state
        }
        if (setupStatus !== 'Running' || !(await hasCloudInitSetupErrors(name))) return body.metadata
        const state = { status: 'Error', status_reason: cloudInitSetupFailureReason }
        const persistedState = instance.config['user.hanasand.provisioning_state']
        if (persistedState !== JSON.stringify(state)) {
            await updateLocalLxdConfig(name, { 'user.hanasand.provisioning_state': JSON.stringify(state) }).catch(() => {})
        }
        return state
    }

    const instance = await getLocalLxdInstance(name)
    if (instance.config?.['user.hanasand.desktop'] === 'argon') return body.metadata
    const planHash = instance.config?.['user.hanasand.setup_plan']
    if (!planHash) return body.metadata

    const setupOptions: RequestInit & { unix: string } = { unix: config.lxd_socket_path, signal: AbortSignal.timeout(1500) }
    const setupPath = await guestFilePath(name, '/var/lib/hanasand-vm-setup/status')
    const setupResponse = await fetch(`http://localhost${setupPath}`, setupOptions).catch(() => null)
    const rawState = setupResponse?.ok ? await setupResponse.text().catch(() => '') : ''
    const [setupStatus, ...messageParts] = rawState.trim().split('\t')
    const setupMessage = messageParts.join('\t').slice(0, 300)
    const cloudInitSetupFailed = setupStatus === 'Running' && await hasCloudInitSetupErrors(name)
    const persistedState = instance.config?.['user.hanasand.provisioning_state']
    const persistedSetupState = persistedState ? parsePersistedSetupState(persistedState) : undefined
    const cloudInitFinished = !setupResponse?.ok && await hasCloudInitFinished(name)
    const cloudInitUserData = instance.config?.['cloud-init.user-data']?.trim() || ''
    let state: State | undefined
    if (cloudInitSetupFailed) {
        // The guest marker is written by the setup script before cloud-init has
        // recorded the final result. A later runcmd failure must take precedence
        // over that optimistic marker so a partially configured VM is not shown
        // as ready.
        state = { status: 'Error', status_reason: cloudInitSetupFailureReason }
    } else if (setupStatus === 'Provisioning' || setupStatus === 'Error' || setupStatus === 'Running') {
        state = { status: setupStatus, status_reason: setupMessage || undefined }
    } else if (cloudInitFinished && !cloudInitUserData && !config.lxd_project) {
        // Some host-worker VMs have no cloud-init payload. Ask the worker for queued or
        // persisted terminal state before declaring setup failed.
        if (statusOptions.allowHostWorkerProbe === false) {
            // The internal host route is the worker source itself. Avoid recursion and
            // trust terminal evidence only; an empty marker is not proof of success.
            state = persistedSetupState && persistedSetupState.status.toLowerCase() !== 'provisioning'
                ? persistedSetupState
                : { status: 'Error', status_reason: missingSetupStatusReason }
        } else {
            state = await hostWorkerSetupStatus(name) || { status: 'Provisioning', status_reason: waitingForHostSetupStatusReason }
        }
    } else if (persistedSetupState && persistedSetupState.status.toLowerCase() !== 'provisioning') {
        state = persistedSetupState
    } else if (cloudInitFinished) {
        state = { status: 'Error', status_reason: missingSetupStatusReason }
    } else {
        state = persistedSetupState
    }
    const setupState = state || { status: 'Provisioning', status_reason: 'Preparing selected services' }

    if (setupState.status !== 'Provisioning' && persistedState !== JSON.stringify(setupState)) {
        await updateLocalLxdConfig(name, { 'user.hanasand.provisioning_state': JSON.stringify(setupState) }).catch(() => {})
    }
    return setupState
}

async function hostWorkerSetupStatus(name: string): Promise<State | undefined> {
    try {
        const response = await internalHostFetch(config.vm_host_id, `/vms/internal/${encodeURIComponent(name)}/status`, { signal: AbortSignal.timeout(2000) })
        if (!response.ok) return undefined
        const body = await response.json() as { status?: unknown; status_reason?: unknown }
        if (typeof body.status !== 'string' || !['running', 'provisioning', 'error'].includes(body.status.toLowerCase())) return undefined
        return {
            status: body.status,
            ...(typeof body.status_reason === 'string' && body.status_reason ? { status_reason: body.status_reason } : {}),
        }
    } catch {
        return undefined
    }
}

async function guestFilePath(name: string, file: string) {
    const id = encodeURIComponent(await physicalName(name))
    return lxdProjectPath(`/1.0/instances/${id}/files?path=${encodeURIComponent(file)}`, config.lxd_project)
}

async function hasCloudInitFinished(name: string) {
    const path = await guestFilePath(name, '/var/lib/cloud/instance/boot-finished')
    const options: RequestInit & { unix: string } = { unix: config.lxd_socket_path, signal: AbortSignal.timeout(1500) }
    const response = await fetch(`http://localhost${path}`, options).catch(() => null)
    return response?.ok === true
}

async function hasCloudInitSetupErrors(name: string) {
    const path = await guestFilePath(name, '/var/lib/cloud/data/result.json')
    const options: RequestInit & { unix: string } = { unix: config.lxd_socket_path, signal: AbortSignal.timeout(1500) }
    const response = await fetch(`http://localhost${path}`, options).catch(() => null)
    if (!response?.ok) return false
    try {
        const result = await response.json() as { v1?: { errors?: unknown } }
        return Array.isArray(result.v1?.errors) && result.v1.errors.length > 0
    } catch {
        return false
    }
}

async function probe(name: string, host = config.vm_host_id): Promise<State> {
    const targetHost = host.toLowerCase()
    const key = `${targetHost}:${name}`
    const cached = checks.get(key)
    if (cached && cached.expires > Date.now()) return cached.result
    const result = (async () => {
        if (targetHost === String(config.vm_host_id).toLowerCase()) {
            if (config.lxd_project) {
                const queued = getLocalProvisionState(name)
                if (queued) return queued
                return localVmStatus(name)
            }
            try {
                const state = await localVmStatus(name)
                if (state.instance_missing) return workerStatus(targetHost, name)
                // A VM becomes "Running" as soon as the guest has booted, but the host
                // may still be installing the services selected during creation. Read the
                // host worker's queued state so the console can keep showing that progress.
                if (state.status.toLowerCase() === 'running') {
                    try {
                        const response = await internalHostFetch(targetHost, `/vms/internal/${encodeURIComponent(name)}/status`, { signal: AbortSignal.timeout(2000) })
                        if (response.ok) {
                            const provision = await response.json() as State
                            if (['provisioning', 'error'].includes(String(provision.status || '').toLowerCase())) return provision
                        }
                    } catch { /* Keep the live LXD state when the worker status is unavailable. */ }
                }
                return state
            }
            catch {
                // LXD cannot report an instance that is still being allocated. Ask the host
                // worker for its queued state so the inventory can show provisioning instead
                // of incorrectly labelling a newly created VM offline.
                return workerStatus(targetHost, name)
            }
        }
        return workerStatus(targetHost, name)
    })()
    if (checks.size >= 512) checks.delete(checks.keys().next().value!)
    checks.set(key, { expires: Date.now() + 5000, result })
    return result
}

async function workerStatus(host: string, name: string): Promise<State> {
    const path = `/vms/internal/${encodeURIComponent(name)}/status`
    const response = await internalHostFetch(host, path, { signal: AbortSignal.timeout(5000) })
    if (response.status === 404) return missingInstance
    if (!response.ok) throw new Error('VM host is not responding.')
    const body = await response.json() as { status?: string; status_reason?: string }
    if (!body.status) throw new Error('VM host did not report a state.')
    return { status: body.status, status_reason: body.status_reason }
}

export async function withLiveVmStatus<T extends Vm>(vm: T, check: (name: string, host?: string) => Promise<State> = probe) {
    if (vm.deleted_at) return { ...vm, status: 'PENDING_DELETION', status_reason: 'Scheduled for deletion. Restore the VM to use it again.', status_checked_at: new Date().toISOString() }
    const status_checked_at = new Date().toISOString()
    const lastCheckedAt = vm.last_checked instanceof Date ? vm.last_checked.getTime() : Date.parse(vm.last_checked || '')
    const createdAt = vm.created instanceof Date ? vm.created.getTime() : Date.parse(vm.created || '')
    if (!Number.isFinite(lastCheckedAt) && Number.isFinite(createdAt) && Date.now() - createdAt > vmStartupGraceMs) {
        return { ...vm, ...missingInstance, status: 'ERROR', status_checked_at }
    }
    try {
        const state = await check(vm.name, vm.primary_host || config.vm_host_id)
        if (state.instance_missing) return { ...vm, ...state, status: 'ERROR', status_checked_at }
        if (vm.device_eth0_ipv4_address !== undefined && (vm.primary_host || config.vm_host_id) === config.vm_host_id) {
            const lease = await localAddress(vm.name, Boolean(vm.device_eth0_ipv4_address)).catch(() => undefined)
            if (lease?.ipv4) vm = { ...vm, device_eth0_ipv4_address: lease.ipv4 }
            else if (lease?.ipv6) vm = { ...vm, device_eth0_ipv6_address: lease.ipv6 }
        }
        return { ...vm, status: state.status.toUpperCase(), status_reason: state.status_reason || (state.status === 'Running' ? '' : `VM is ${state.status.toLowerCase()}.`), status_checked_at }
    } catch {
        return { ...vm, status: 'OFFLINE', status_reason: 'Cannot reach this VM on its host.', status_checked_at }
    }
}

export async function withLiveVmStatuses<T extends Vm>(vms: T[]) {
    const localHost = String(config.vm_host_id).toLowerCase()
    const hasLocalVms = vms.some(vm => !vm.deleted_at && String(vm.primary_host || localHost).toLowerCase() === localHost)
    let states: Map<string, State> | undefined
    if (hasLocalVms) {
        try { states = await localVmStatusInventory() } catch { /* Each local VM receives the same unavailable status below. */ }
    }

    return Promise.all(vms.map(vm => {
        const targetHost = String(vm.primary_host || localHost).toLowerCase()
        if (vm.deleted_at || targetHost !== localHost) return withLiveVmStatus(vm)
        return withLiveVmStatus(vm, async name => {
            const state = states?.get(name.toLowerCase())
            if (state?.status_reason?.startsWith('Copying home directories')) return state
            if (state && state.status_reason && state.status.toLowerCase() === 'provisioning') {
                // The persisted LXD marker can outlive the host worker. Ask the worker
                // whether setup is active; it converts an abandoned marker to Error.
                return probe(name, targetHost).catch(() => state)
            }
            if (!state) {
                const queued = getLocalProvisionState(name)
                if (queued) return queued
                // A successful full inventory already covers previously observed instances.
                // New allocations may still be queued in a different worker.
                const checked = vm.last_checked && new Date(vm.last_checked).getTime()
                if (states && checked && checked < Date.now() - vmStartupGraceMs) return missingInstance
                return probe(name, targetHost)
            }
            return state
        })
    }))
}

function parsePersistedSetupState(raw: string): State | undefined {
    try {
        const value = JSON.parse(raw) as { status?: unknown; message?: unknown; status_reason?: unknown }
        const message = typeof value.message === 'string' ? value.message : value.status_reason
        if (['Provisioning', 'Error', 'Running'].includes(String(value.status)) && typeof message === 'string') {
            return { status: String(value.status), status_reason: message.slice(0, 300) }
        }
    } catch { /* Keep the VM's live LXD state if the setup marker is malformed. */ }
    return undefined
}

const inventoryInstances = new WeakMap<State, LocalInstance>()

async function localAddress(name: string, hasAddress: boolean) {
    const state = (await localVmStatusInventory()).get(name.toLowerCase())
    const instance = state && inventoryInstances.get(state)
    if (!instance || (hasAddress && !instance.expanded_devices?.eth0?.['ipv4.address'])) return
    const { instanceLease } = await import('./lxd.ts')
    return instanceLease(instance)
}

function localVmStatusInventory() {
    if (localInventory && localInventory.expires > Date.now()) return localInventory.result
    const result = (async () => {
        const options: RequestInit & { unix: string } = { unix: config.lxd_socket_path, signal: AbortSignal.timeout(1500) }
        const inventoryPath = lxdProjectPath('/1.0/instances?recursion=1', config.lxd_project)
        const response = await fetch(`http://localhost${inventoryPath}`, options)
        if (!response.ok) throw new Error('VM host is not responding.')
        const body = await response.json() as { metadata?: LocalInstance[] }
        if (!Array.isArray(body.metadata)) throw new Error('VM host did not return its instances.')
        return new Map(publicInstances(body.metadata)
            .filter((instance): instance is LocalInstance & { name: string; status: string } => Boolean(instance.name && instance.status))
            .map(instance => {
                const state = instance.status === 'Frozen' ? { status: instance.status } : provisioningState(instance) || { status: instance.status }
                inventoryInstances.set(state, instance)
                return [instance.name.toLowerCase(), state] as [string, State]
            }))
    })()
    localInventory = { expires: Date.now() + 5000, result }
    return result
}

function provisioningState(instance: LocalInstance): State | undefined {
    const transfer = instance.config?.['user.hanasand.transfer']
    if (transfer) {
        if (transfer === 'failed' || Date.now() - Number(transfer) > 3 * 3600000) {
            return { status: 'Error', status_reason: 'Transfer incomplete. Check the original VM before using this copy.' }
        }
        return { status: 'Provisioning', status_reason: 'Copying home directories and verifying files…' }
    }
    const raw = instance.config?.[provisioningConfigKey]
    if (!raw) return undefined
    try {
        const value = JSON.parse(raw) as { status?: unknown; message?: unknown; status_reason?: unknown }
        const message = typeof value.message === 'string' ? value.message : value.status_reason
        if ((value.status !== 'Provisioning' && value.status !== 'Error') || typeof message !== 'string') return undefined
        return { status: value.status, status_reason: message.slice(0, 300) }
    } catch {
        return undefined
    }
}
