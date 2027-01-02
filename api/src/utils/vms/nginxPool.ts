import { previewPayload, previewStarter, installPreview } from './previewReserve.ts'
import { sandboxStarter } from './sandboxStarter.ts'
import { createHash, randomBytes } from 'node:crypto'
import { projectScript, configure, health, projectHealth } from './nginxPoolScripts.ts'
import config from '#constants'
import { withDatabaseAdvisoryLock } from '#db'
import { claimKey, clearPoolLookup, rememberAssignment, poolInventory, poolKey, reserveName } from './nginxInstances.ts'
import type { LxdInstance } from './lxdDetails.ts'
import { requestLxdJson, type LxdRequestOptions } from './lxdTransport.ts'
import { waitForLxdOperation } from './lxdOperations.ts'
import type { VmProvisionOptions } from './provisionOnHost.ts'
import { ubuntuAptCacheDevice } from './ubuntuAptCache.ts'
import { vmSetupUserData } from './vmSetupUserData.ts'

const loginKey = 'user.hanasand.prepared_login'
const starterKey = 'user.hanasand.sandbox_template'
const previewRevision = createHash('sha256').update(JSON.stringify(previewStarter)).digest('hex')
const revision = createHash('sha256').update(JSON.stringify(sandboxStarter)).digest('hex')

export function matchesStarter(plan: VmProvisionOptions) {
    return plan.os === 'ubuntu-24.04' && plan.resources?.cpu === '2' && plan.resources.memory === '4GiB'
        && plan.resources.disk === '20GiB' && plan.services?.length === 1 && plan.services[0] === 'nodejs'
        && !plan.aptPackages?.length && !plan.dnfPackages?.length && !plan.websiteHtml && !plan.minecraftAddons?.length
        && JSON.stringify(plan.nextjsProjectFiles) === JSON.stringify(sandboxStarter)
}

const poolLock = 'vm-nginx-pool:' + config.vm_host_id
const statusKey = 'user.hanasand.provisioning_state'
const lifetime = 24 * 3600_000
const target = Math.min(4, Math.max(0, Number.parseInt(process.env.VM_NGINX_POOL_SIZE || '0', 10) || 0))
const pathFor = (vm: LxdInstance) => '/1.0/instances/' + encodeURIComponent(vm.name)

export function matchesNginxPlan(plan: VmProvisionOptions) {
    const { resources, services } = plan
    return (plan.os || 'ubuntu-24.04') === 'ubuntu-24.04' && resources?.cpu === '1'
        && resources.memory === '2GiB' && resources.disk === '10GiB'
        && !plan.aptPackages?.length && !plan.nextjsProjectFiles?.length && !plan.minecraftAddons?.length
        && Boolean(services?.length && services.every(id => id === 'nginx' || id === 'website'))
        && Buffer.byteLength(plan.websiteHtml || '') < 90000
}

async function request<T>(path: string, options?: LxdRequestOptions) {
    const response = await requestLxdJson<T>(config.lxd_socket_path, path, options)
    if (response.error || response.status_code >= 400) throw new Error(response.error || 'Nginx pool request failed.')
    return response
}

async function change(path: string, method: string, body?: unknown) {
    const result = await request(path, { method, body })
    return waitForLxdOperation<{ metadata?: { return?: number, output?: Record<string, string> } }>(request, result.operation, 180)
}

async function exec(vm: LxdInstance, script: string, ...args: string[]) {
    const result = await change(pathFor(vm) + '/exec', 'POST', {
        command: ['/bin/bash', '-euc', script, 'nginx-pool', ...args],
        // LXD 5.21's VM agent terminates detached commands without an output stream.
        'record-output': true, 'wait-for-websocket': false, interactive: false,
    })
    const metadata = result?.metadata.metadata
    for (const path of Object.values(metadata?.output || {})) {
        if (path.startsWith(pathFor(vm) + '/logs/exec-output/')) await request(path, { method: 'DELETE' }).catch(() => {})
    }
    return metadata?.return === 0
}

function spare(vm: LxdInstance) {
    return vm.type === 'virtual-machine' && reserveName.test(vm.name) && !vm.config?.[claimKey]
        && !vm.config?.['user.hanasand.delete_after'] && !vm.config?.['user.hanasand.setup_plan']
        && ['building', 'ready'].includes(vm.config?.[poolKey] || '')
}

function ready(vm: LxdInstance, project: boolean, preview = false) {
    const values = vm.config
    if (!spare(vm) || values?.[poolKey] !== 'ready' || vm.status !== 'Running') return false
    if (values[loginKey] !== undefined && (!project || !/^warmv-[0-9a-f]{6}$/.test(vm.name)
        || values[loginKey] !== 'sandbox-' + vm.name.slice(6))) return false
    return (project ? values[starterKey] === (preview ? previewRevision : revision) : !values[starterKey])
        && values['limits.cpu'] === (project && !preview ? '2' : '1') && values['limits.memory'] === (project && !preview ? '4GiB' : '2GiB')
        && vm.expanded_devices?.root?.size === (project ? '20GiB' : '10GiB') && Date.parse(vm.created_at || '') > Date.now() - lifetime
}

// This is a suggestion only. The claim must recheck inventory under the lock.
export async function preparedStarterName(options: VmProvisionOptions): Promise<string | undefined> {
    if (!target || config.lxd_project || !matchesStarter(options)) return
    const pool = await poolInventory()
    const claimed = new Set(pool.map(vm => vm.config?.[claimKey]))
    return pool.find(vm => ready(vm, true) && vm.config?.[loginKey] && !claimed.has(vm.config[loginKey]))?.config?.[loginKey]
}

const running = { status: 'Running', message: 'Setup complete' }

export async function claimNginx(name: string, options: VmProvisionOptions, hash: string) {
    const data = previewPayload(name, options)
    const project = !!data || matchesStarter(options)
    if (!target || config.lxd_project || (!project && !matchesNginxPlan(options)) || !/^[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(name)
        || reserveName.test(name) || ['root', 'nobody'].includes(name)) return false
    const vm = await withDatabaseAdvisoryLock(poolLock, async () => {
        const pool = await poolInventory()
        if (pool.some(item => item.config?.[claimKey] === name)) throw new Error('VM name is already assigned.')
        const available = pool.filter(item => ready(item, project, !!data))
        const candidate = available.find(item => item.config?.[loginKey] === name) || available[0]
        if (!candidate) return
        const prepared = project && candidate.config?.[loginKey] === name
        await change(pathFor(candidate), 'PATCH', { config: {
            [poolKey]: prepared ? 'assigned' : 'assigning', [claimKey]: name, 'user.hanasand.setup_plan': hash,
            [statusKey]: JSON.stringify(prepared ? running : { status: 'Provisioning', message: project ? 'Starting Next.js application' : 'Publishing website' }),
        } })
        // Name validation may have cached a miss. Let the console see the
        // pending claim immediately without exposing the guest before setup.
        if (prepared) rememberAssignment(candidate, name)
        else clearPoolLookup()
        return candidate
    })
    if (!vm) return false
    const login = vm.config?.[loginKey] || vm.name
    if (project && login === name) return true
    const script = project ? projectScript(data ? installPreview : '') : configure
    const ok = await exec(vm, script, login, name, data || Buffer.from(options.websiteHtml || '').toString('base64')).catch(() => false)
    await change(pathFor(vm), 'PATCH', { config: {
        [poolKey]: 'assigned', [statusKey]: JSON.stringify(ok ? running
            : { status: 'Error', message: 'VM assignment failed.' }),
    } })
    if (ok) rememberAssignment(vm, name)
    else clearPoolLookup()
    if (!ok) throw new Error('VM assignment failed.')
    return true
}

async function buildReserve(project: boolean, preview = false) {
    const suffix = randomBytes(3).toString('hex')
    const name = 'warmv-' + suffix
    const login = project ? 'sandbox-' + suffix : name
    const profile = (await request<LxdInstance>('/1.0/profiles/default')).metadata
    const pool = profile.devices?.root?.pool
    if (!pool) throw new Error('No default root storage pool.')
    await change('/1.0/instances', 'POST', {
        name, type: 'virtual-machine', profiles: ['default'],
        devices: { ...ubuntuAptCacheDevice('ubuntu-24.04'), root: { type: 'disk', path: '/', pool, size: project ? '20GiB' : '10GiB' } },
        config: { [poolKey]: 'building', 'limits.cpu': project && !preview ? '2' : '1', 'limits.memory': project && !preview ? '4GiB' : '2GiB',
            ...(project ? { [starterKey]: preview ? previewRevision : revision, [loginKey]: login } : {}),
            'cloud-init.user-data': vmSetupUserData(login, project
                ? { services: ['nodejs'], nextjsProjectFiles: preview ? previewStarter : sandboxStarter } : { services: ['nginx'] }) },
        source: { type: 'image', alias: 'hanasand-ubuntu-24.04-vm' },
    })
    const { reserveIpv4 } = await import('./persistentIpv4.ts')
    await reserveIpv4((await request<LxdInstance>('/1.0/instances/' + name)).metadata)
    await change('/1.0/instances/' + name + '/state', 'PUT', { action: 'start' })
}

export async function replenishNginx() {
    if (!target || config.lxd_project) return
    await withDatabaseAdvisoryLock(poolLock + ':build', async () => {
        const pool = (await poolInventory()).filter(spare)
        for (const vm of pool) {
            const age = Date.now() - Date.parse(vm.created_at || '')
            if (age > lifetime || (age > 900000 && (vm.status !== 'Running' || vm.config?.[poolKey] === 'building'))) {
                await withDatabaseAdvisoryLock(poolLock, async () => {
                    const current = (await request<LxdInstance>(pathFor(vm))).metadata
                    if (!spare(current) || current.config?.['volatile.uuid'] !== vm.config?.['volatile.uuid']) return
                    if (current.status === 'Running') await change(pathFor(vm) + '/state', 'PUT', { action: 'stop', force: true })
                    await change(pathFor(vm), 'DELETE')
                })
            } else if (vm.status === 'Running' && vm.config?.[poolKey] === 'building' && await exec(vm, vm.config[starterKey] ? projectHealth : health, vm.config[loginKey] || '').catch(() => false)) {
                await change(pathFor(vm), 'PATCH', { config: { [poolKey]: 'ready' } })
            }
        }
        const projects = pool.filter(vm => vm.config?.[starterKey])
        if (!projects.some(vm => vm.config?.[starterKey] === previewRevision)) await buildReserve(true, true)
        if (projects.filter(vm => vm.config?.[starterKey] === revision).length < Math.min(target, 2)) await buildReserve(true)
        if (pool.length - projects.length < target) await buildReserve(false)
    })
}
