import { networkLease } from './networkLease.ts'
import { installAgentRecovery } from './guestAgentRecovery.ts'
import { demandPage } from './demandPaging.ts'
import { checkpointPatch, canCheckpoint } from './diskCheckpoint.ts'
import { physicalName, publicInstances, resolveInstancePath } from './nginxInstances.ts'
import { ubuntuAptCacheDevice } from './ubuntuAptCache.ts'
import { createHash, randomBytes } from 'node:crypto'
import config from '#constants'
import { requestLxdJson, type LxdRequestOptions, type LxdResponse } from './lxdTransport.ts'
import { mapLxdDetails, type LxdInstance, type LxdState } from './lxdDetails.ts'
import { waitForInstanceOperations, waitForLxdOperation as waitForOperation } from './lxdOperations.ts'
import { writeVmDetails, type VmDetails } from './vmDetails.ts'
import { validateVmLoginName } from './vmLoginUserData.ts'
import { vmSetupUserData } from './vmSetupUserData.ts'
import { nixosProvisionCommand } from './nixosSetup.ts'
import type { VmProvisionOptions } from './provisionOnHost.ts'

// Match Inspur's configured `images` remote. The old linuxcontainers.org
// endpoint does not publish these aliases and LXD treats the alias as a
// fingerprint when it cannot resolve it.
const lxdImageServer = 'https://images.lxd.canonical.com'
const cachedImageAliases: Partial<Record<NonNullable<VmProvisionOptions['os']>, string>> = {
    kali: 'kali-vm',
    'nixos-26.05': 'nixos-26.05-vm',
    'centos-stream-10': 'centos-stream-10-vm',
}

export function vmImageSource(os: NonNullable<VmProvisionOptions['os']>): { server: string; alias: string } | undefined {
    switch (os) {
        case 'ubuntu-22.04': return { server: config.lxd_image_server, alias: '22.04' }
        case 'ubuntu-24.04': return { server: config.lxd_image_server, alias: '24.04' }
        case 'ubuntu-26.04': return { server: config.lxd_image_server, alias: '26.04' }
        case 'ubuntu-24.04-desktop': return { server: lxdImageServer, alias: 'ubuntu/24.04/desktop' }
        case 'debian-13': return { server: lxdImageServer, alias: 'debian/13/cloud' }
        case 'puredarwin':
        case 'kali': return undefined
        case 'nixos-26.05': return undefined
        case 'fedora-44': return { server: lxdImageServer, alias: 'fedora/44/cloud' }
        case 'almalinux-9': return { server: lxdImageServer, alias: 'almalinux/9/cloud' }
        case 'rocky-9': return { server: lxdImageServer, alias: 'rockylinux/9/cloud' }
        case 'centos-stream-10': return { server: lxdImageServer, alias: 'centos/10-Stream/cloud' }
        default: throw new Error('Unsupported VM image.')
    }
}

type LxdRequest = <T>(path: string, options?: LxdRequestOptions) => Promise<LxdResponse<T>>
type VmDetailsWriter = (details: VmDetails) => Promise<unknown>

let lxdRequestImpl: LxdRequest = defaultLxdRequest
let vmDetailsWriter: VmDetailsWriter = writeVmDetails

export function setLxdRequestForTest(request: LxdRequest) {
    lxdRequestImpl = request
    return () => {
        lxdRequestImpl = defaultLxdRequest
    }
}

export function setVmDetailsWriterForTest(writer: VmDetailsWriter) {
    vmDetailsWriter = writer
    return () => {
        vmDetailsWriter = writeVmDetails
    }
}

export async function canUseLocalLxd() {
    try {
        await lxdRequest('/1.0')
        return true
    } catch {
        return false
    }
}

export async function provisionLocalLxdInstance(name: string, options: VmProvisionOptions = {}, transfer = false) {
    const existing = await getLocalLxdInstance(name).catch(() => null)
    if (transfer && existing) throw new Error('Transfer requires an unused VM name.')
    const selectedOs = options.os || 'ubuntu-24.04'
    const darwin = selectedOs === 'puredarwin'
    const venus = darwin && config.lxd_socket_path === '/host/run/hanasand-pd/lxd.sock'
    const nixos = selectedOs === 'nixos-26.05'
    if (darwin && (config.vm_host_id !== 'inspur' || config.lxd_project || transfer)) throw new Error('PureDarwin requires a new Inspur VM.')
    const selectedImage = vmImageSource(selectedOs)
    const selectedResources = options.resources || { cpu: '1', memory: '2GiB', disk: '10GiB' }
    const selectedServices = [...new Set(options.services || [])].sort()
    const selectedAptPackages = [...new Set(options.aptPackages || [])].sort()
    const optionsForHash = { ...options }
    delete optionsForHash.aptPackages
    const setupHash = createSetupHash({ ...optionsForHash, os: selectedOs, resources: selectedResources, services: selectedServices, ...(selectedAptPackages.length ? { aptPackages: selectedAptPackages } : {}) })
    const hasNonDefaultSetup = selectedOs !== 'ubuntu-24.04'
        || selectedResources.cpu !== '1'
        || selectedResources.memory !== '2GiB'
        || selectedResources.disk !== '10GiB'
        || selectedServices.length > 0
        || selectedAptPackages.length > 0
        || Boolean(options.websiteHtml)
    if (existing && existing.type !== 'virtual-machine') {
        throw new Error(`The existing LXD instance is a ${existing.type || 'container'}, not a virtual machine. It was left untouched.`)
    }
    if (darwin) validateVmLoginName(name)
    const darwinPassword = darwin && !existing ? randomBytes(24).toString('hex') : undefined
    const darwinBootstrapData = darwinPassword
        ? `HANASAND-VM-BOOTSTRAP 1\n${name}\n${darwinPassword}\n`
        : undefined
    if (!existing) {
        if (!transfer && !config.lxd_project && process.env.VM_NGINX_POOL_SIZE && selectedOs === 'ubuntu-24.04') {
            const { claimNginx } = await import('./nginxPool.ts')
            const plan = { ...options, resources: selectedResources, services: selectedServices }
            if (await claimNginx(name, plan, setupHash)) return refreshLocalLxdDetails(name, true)
        }
        const rootDiskPool = venus ? 'pd' : await localRootDiskPool()
        const cs2Cache = selectedOs === 'ubuntu-24.04' && selectedServices.includes('game-cs2')
            && await lxdRequest('/1.0/instances/original-cs2/snapshots/clean').then(() => true).catch(() => false)
        const cachedAlias = cachedImageAliases[selectedOs] || `hanasand-${selectedOs}-vm`
        const cachedImage = cs2Cache ? false : await lxdRequest(`/1.0/images/aliases/${encodeURIComponent(cachedAlias)}`).then(() => true).catch(() => false)
        const image = cs2Cache
            ? { type: 'copy', source: 'original-cs2/clean', instance_only: true }
            : cachedImage
                ? { type: 'image', alias: cachedAlias }
                : selectedImage ? { type: 'image', mode: 'pull', server: selectedImage.server, protocol: 'simplestreams', alias: selectedImage.alias }
                    : undefined
        if (!image && darwin) throw new Error('PureDarwin desktop image is unavailable on this host.')
        if (!image && nixos) throw new Error('The qualified NixOS 26.05 VM image is not installed on this host.')
        if (!image) throw new Error('The Kali VM image is not cached on this host. Import the verified Kali cloud image before creating VMs.')
        const response = await lxdRequest<unknown>('/1.0/instances', {
            method: 'POST',
            body: {
                name,
                type: 'virtual-machine',
                profiles: ['default'],
                devices: {
                    ...(selectedServices.length || selectedAptPackages.length ? ubuntuAptCacheDevice(selectedOs) : {}),
                    root: { type: 'disk', path: '/', pool: rootDiskPool, size: selectedResources.disk, ...(darwin ? { 'io.bus': 'virtio-blk' } : {}) },
                    ...(darwinBootstrapData ? { config: { type: 'disk', source: 'cloud-init:config' } } : {}),
                },
                config: {
                    'limits.cpu': darwin ? await desktopCpus(name, Number(selectedResources.cpu)) : selectedResources.cpu,
                    'limits.memory': selectedResources.memory,
                    ...(selectedOs === 'kali' ? { 'security.secureboot': 'false' } : {}),
                    ...(nixos ? { 'security.secureboot': 'false' } : {}),
                    'user.hanasand.setup_plan': setupHash,
                    ...(transfer ? { 'user.hanasand.transfer': String(Date.now()) } : {}),
                    ...(darwin ? {
                        'security.secureboot': 'false',
                        ...(venus ? { 'user.hanasand.runtime': 'venus' } : {
                            'raw.qemu': '-device usb-kbd -device usb-tablet -cpu host',
                            'raw.qemu.conf': '[device "qemu_gpu"]\ndriver = "VGA"',
                        }),
                        'user.hanasand.desktop': 'argon',
                        'security.agent.metrics': 'true',
                        'user.hanasand.lxd-agent': 'initializing',
                        'user.hanasand.disk_login': name,
                        'user.hanasand.sudo_password': darwinPassword || '',
                        'cloud-init.user-data': darwinBootstrapData || '',
                    } : nixos ? {
                        'user.hanasand.provisioning_state': JSON.stringify({ status: 'Provisioning', message: 'Applying the NixOS service configuration' }),
                    } : {
                        'user.hanasand.provisioning_state': JSON.stringify({ status: 'Provisioning', message: 'Preparing selected services' }),
                        'cloud-init.user-data': vmSetupUserData(name, { ...options, os: selectedOs, resources: selectedResources, services: selectedServices, aptPackages: selectedAptPackages }),
                    }),
                },
                source: image,
            },
        })
        // A directory-backed LXD pool copies the 67 GB CS2 cache in full.
        await waitForLxdOperation(response.operation, cs2Cache ? 900 : venus ? 300 : 120)
    } else if (!existing.config?.['user.hanasand.setup_plan'] && hasNonDefaultSetup) {
        const message = 'This existing VM has no saved setup plan and cannot apply the selected services. Create a new VM to install them.'
        await updateLocalLxdConfig(name, {
            'user.hanasand.setup_plan': setupHash,
            'user.hanasand.provisioning_state': JSON.stringify({ status: 'Error', message }),
        }).catch(() => {})
        throw new Error(message)
    } else if (existing.config?.['user.hanasand.setup_plan'] && existing.config['user.hanasand.setup_plan'] !== setupHash) {
        throw new Error('This VM was created with a different setup plan. Create a new VM to apply the selected operating system, resources, or services.')
    } else if (existing.config?.['user.hanasand.provisioning_state']) {
        const state = parseSetupState(existing.config['user.hanasand.provisioning_state'])
        if (state?.status === 'Error') throw new Error(state.message)
    }

    if (darwin) {
        const state = existing?.config?.['user.hanasand.lxd-agent']
        if (!existing || state === 'initializing') {
            await updateLocalLxdConfig(name, { 'user.hanasand.lxd-agent': 'pending' })
        }
        if (!existing || state === 'pending' || state === 'initializing') {
            const deadline = Date.now() + (venus ? 180000 : 60000)
            while ((await getLocalLxdInstance(name)).config?.['user.hanasand.lxd-agent'] !== 'ready') {
                if (Date.now() >= deadline) throw new Error('PureDarwin agent credentials were not provisioned. The VM remains stopped.')
                await sleep(1000)
            }
        }
    }
    await setLocalLxdInstanceState(name, 'start', { tolerateAlready: true })
    if (nixos) {
        if (selectedServices.length || selectedAptPackages.length || options.websiteHtml) {
            const command = nixosProvisionCommand({ services: selectedServices, aptPackages: selectedAptPackages, websiteHtml: options.websiteHtml })
            const started = await lxdRequest<{ operation?: string }>(`/1.0/instances/${encodeURIComponent(name)}/exec`, {
                method: 'POST', timeout: 15000,
                body: { command: ['bash', '-lc', command], 'wait-for-websocket': false, 'record-output': true },
            })
            const result = await waitForLxdOperation<{ metadata?: { return?: number } }>(started.operation, 1800)
            if (result?.metadata?.metadata?.return !== 0) throw new Error('NixOS could not apply the selected packages and services. Check the VM setup log and try again.')
        }
        await updateLocalLxdConfig(name, { 'user.hanasand.provisioning_state': JSON.stringify({ status: 'Running', message: 'NixOS setup is ready' }) })
    }
    return refreshLocalLxdDetails(name)
}

// LXD hot-plugs CPUs for numeric limits. Argon needs the entire topology at boot.
// Pick distinct physical cores from one socket, distributing guests by name.
async function desktopCpus(name: string, count: number) {
    if (count === 1) return '1'
    type Socket = { cores: { threads: { id: number; online: boolean; isolated: boolean }[] }[] }
    const { metadata } = await lxdRequest<{ cpu: { sockets: Socket[] } }>('/1.0/resources')
    const pools = metadata.cpu.sockets.map(socket => socket.cores.flatMap(core => {
        const thread = core.threads.find(item => item.online && !item.isolated)
        return thread ? [thread.id] : []
    })).filter(ids => ids.length >= count)
    if (!pools.length) throw new Error('Insufficient online cores for this desktop.')
    const hash = createHash('sha256').update(name).digest()
    const pool = pools[hash.readUInt32BE(0) % pools.length]
    const start = hash.readUInt32BE(4) % (pool.length - count + 1)
    return pool.slice(start, start + count).join(',')
}

async function localRootDiskPool() {
    const profile = await lxdRequest<{ devices?: Record<string, Record<string, string>> }>('/1.0/profiles/default')
    const pool = profile.metadata.devices?.root?.pool?.trim()
    if (!pool) throw new Error('The default LXD profile must define a root storage pool before creating VMs.')
    return pool
}

function createSetupHash(options: VmProvisionOptions) {
    return createHash('sha256').update(JSON.stringify(options)).digest('hex')
}

function parseSetupState(raw: string) {
    try {
        const state = JSON.parse(raw) as { status?: unknown, message?: unknown }
        return typeof state.status === 'string' && typeof state.message === 'string' ? state as { status: string, message: string } : undefined
    } catch {
        return undefined
    }
}

export async function getLocalLxdInstance(name: string) {
    const response = await lxdRequest<LxdInstance>(`/1.0/instances/${encodeURIComponent(name)}`)
    return { ...response.metadata, name, etag: response.etag }
}

export async function updateLocalLxdConfig(name: string, configValues: Record<string, string>) {
    const response = await lxdRequest<unknown>(`/1.0/instances/${encodeURIComponent(name)}`, {
        method: 'PATCH',
        body: { config: configValues },
    })
    if (response.operation) await waitForLxdOperation(response.operation, 30)
}

// Keep agent readiness off the start response path. Stop retries if the VM was replaced or stopped.
function scheduleAgentRecovery(name: string, instance: LxdInstance) {
    if (instance.config?.['user.hanasand.desktop'] === 'argon') return
    const uuid = instance.config?.['volatile.uuid']
    if (!uuid || config.lxd_project || config.vm_host_id === 'staging-disabled' || instance.type !== 'virtual-machine') return
    const retry = (attempt: number) => {
        setTimeout(async () => {
            try {
                const vm = await getLocalLxdInstance(name)
                if (vm.config?.['volatile.uuid'] !== uuid || vm.status !== 'Running' || vm.config['user.hanasand.delete_after']) return
                const started = await lxdRequest('/1.0/instances/' + encodeURIComponent(name) + '/exec', {
                    method: 'POST', timeout: 8000, body: { command: ['sh', '-c', installAgentRecovery], interactive: false },
                })
                const result = await waitForLxdOperation<{ metadata?: { return?: number } }>(started.operation, 20)
                if (result?.metadata.metadata?.return === 0) return
            } catch { /* Guest agent may still be starting. */ }
            if (attempt < 5) retry(attempt + 1)
            else console.warn('Guest agent recovery could not be installed on', name)
        }, attempt === 0 ? 5000 : 20000).unref()
    }
    retry(0)
}

// A power action needs host confirmation only. Guest network and disk telemetry
// are collected independently once the agent has booted.
export async function startExistingVm(name: string, instance: LxdInstance) {
    if (instance.config?.['user.hanasand.delete_after']) throw new Error('Restore this VM before starting.')
    if (instance.status?.toLowerCase() === 'running') return
    const agent = instance.config?.['user.hanasand.lxd-agent']
    if (agent === 'pending' || agent === 'initializing') throw new Error('PureDarwin agent credentials are still being provisioned.')
    if (config.vm_host_id === 'inspur' && !config.lxd_project) {
        if (instance.expanded_devices?.eth0?.network === 'lxdbr0' && !instance.expanded_devices.eth0['ipv4.address']) {
            const { reserveIpv4 } = await import('./persistentIpv4.ts')
            await reserveIpv4({ ...instance, name: await physicalName(name) })
            instance = await getLocalLxdInstance(name)
        }
        const patch = checkpointPatch(instance)
        if (patch && instance.etag) {
            const path = `/1.0/instances/${encodeURIComponent(name)}`
            const result = await lxdRequest(path, { method: 'PUT', ifMatch: instance.etag, body: {
                architecture: instance.architecture, description: instance.description, profiles: instance.profiles,
                ephemeral: false, devices: patch.devices, config: { ...instance.config, ...patch.config },
            } })
            await waitForLxdOperation(result.operation, 30)
            instance = await getLocalLxdInstance(name)
        }
        if (!instance.stateful) await demandPage('cold', instance)
    }
    if (instance.stateful && await demandPage('start', instance)) return scheduleAgentRecovery(name, instance)
    const response = await requestStateTransition(name, 'start', instance.stateful === true)
    await waitForLxdOperation(response.operation, 90)
    const current = await getLocalLxdInstance(name)
    if (current.status?.toLowerCase() !== 'running') throw new Error('VM did not reach running state.')
    scheduleAgentRecovery(name, current)
}

export async function setLocalLxdInstanceState(name: string, action: 'start' | 'stop' | 'restart', options: { tolerateAlready?: boolean, save?: boolean } = {}) {
    if (action === 'restart') {
        await setLocalLxdInstanceState(name, 'stop', { tolerateAlready: true })
        return setLocalLxdInstanceState(name, 'start', { tolerateAlready: true })
    }

    const instance = await getLocalLxdInstance(name)
    if (action === 'start' && instance.config?.['user.hanasand.delete_after']) throw new Error('This VM is scheduled for deletion. Restore it before starting.')
    const current = (instance.status || '').toLowerCase()
    if (options.tolerateAlready && ((action === 'start' && current === 'running') || (action === 'stop' && current === 'stopped'))) {
        return refreshLocalLxdDetails(name)
    }

    await waitForInstanceOperations(lxdRequest, name, 120)

    const stateful = action === 'start' ? instance.stateful === true : options.save === true && canCheckpoint(instance)
    if (action === 'start' && config.vm_host_id === 'inspur' && !config.lxd_project && current === 'stopped') {
        await startExistingVm(name, instance)
        return refreshLocalLxdDetails(name)
    }
    const saved = action === 'stop' && stateful && await demandPage('save', instance)
    if (!saved) {
        const response = await requestStateTransition(name, action, stateful)
        await waitForLxdOperation(response.operation, 90)
    }
    if (action === 'start') scheduleAgentRecovery(name, instance)
    const details = await refreshLocalLxdDetails(name)
    if (action === 'stop' && (details.status.toLowerCase() !== 'stopped' || (stateful && !details.stateful))) {
        throw new Error('The host did not confirm the requested shutdown.')
    }
    if (action === 'stop' && stateful && !saved) {
        // The original, full LXD checkpoint remains usable if conversion fails.
        await demandPage('prepare', { ...instance, stateful: true }).catch(error => {
            console.warn('Unable to prepare demand-paged VM checkpoint', name, error.message)
        })
    }
    return details
}

export function instanceLease(instance: Partial<LxdInstance>) {
    return networkLease(instance, async path => {
        const response = await lxdRequest<Array<{ hwaddr: string; address: string }>>(path, { timeout: 1500 })
        return Array.isArray(response.metadata) ? response.metadata : []
    })
}

export async function refreshLocalLxdDetails(name: string, requireState = false) {
    const instance = await getLocalLxdInstance(name)
    const state = await lxdRequest<LxdState>(`/1.0/instances/${encodeURIComponent(name)}/state`).then(response => response.metadata).catch(error => {
        if (requireState) throw error
        return null
    })
    const details = mapLxdDetails(instance, state)
    if (!details.device_eth0_ipv4_address) {
        const lease = await instanceLease(instance)
        details.device_eth0_ipv4_address = lease.ipv4 || ''
    }
    await vmDetailsWriter(details)
    return details
}

export async function waitForLxdOperation<T = unknown>(operation: string | undefined, timeoutSeconds: number) {
    return waitForOperation<T>(lxdRequest, operation, timeoutSeconds)
}

async function requestStateTransition(name: string, action: 'start' | 'stop', stateful: boolean) {
    const path = `/1.0/instances/${encodeURIComponent(name)}/state`
    const body = {
        action,
        timeout: 60,
        ...(stateful ? { stateful: true } : { force: true }),
    }

    for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
            return await lxdRequest<unknown>(path, {
                method: 'PUT',
                body,
            })
        } catch (error) {
            if (!isBusyCreateOperation(error) || attempt === 2) {
                throw error
            }

            await waitForInstanceOperations(lxdRequest, name, 120)
            await sleep(750)
        }
    }

    throw new Error(`Failed to ${action} ${name}.`)
}

function isBusyCreateOperation(error: unknown) {
    return error instanceof Error && /busy running a ["']?(?:create|copy|clone|snapshot|restore)["']? operation/i.test(error.message)
}

function sleep(ms: number) {
    return new Promise(resolve => setTimeout(resolve, ms))
}

export async function lxdRequest<T>(path: string, options: LxdRequestOptions = {}) {
    return lxdRequestImpl<T>(path, options)
}

async function defaultLxdRequest<T>(path: string, options: LxdRequestOptions = {}) {
    const scoped = lxdProjectPath(await resolveInstancePath(path), config.lxd_project)
    const response = await requestLxdJson<T>(config.lxd_socket_path, scoped, options)
    if (response.status_code >= 400 || response.error) {
        throw new Error(response.error || `LXD returned ${response.status_code}`)
    }

    if (path === '/1.0/instances?recursion=1' && Array.isArray(response.metadata)) {
        response.metadata = publicInstances(response.metadata) as T
    }
    return response
}

export function lxdProjectPath(path: string, project: string) {
    if (!project) return path
    const queryIndex = path.indexOf('?')
    const pathname = queryIndex < 0 ? path : path.slice(0, queryIndex)
    const query = new URLSearchParams(queryIndex < 0 ? '' : path.slice(queryIndex + 1))
    query.set('project', project)
    return `${pathname}?${query.toString()}`
}
