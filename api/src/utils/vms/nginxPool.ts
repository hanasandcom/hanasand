import { sandboxStarter } from './sandboxStarter.ts'
import { createHash } from 'node:crypto'
import { randomBytes } from 'node:crypto'
import config from '#constants'
import { withDatabaseAdvisoryLock } from '#db'
import { claimKey, clearPoolLookup, poolInventory, poolKey, reserveName } from './nginxInstances.ts'
import type { LxdInstance } from './lxdDetails.ts'
import { requestLxdJson, type LxdRequestOptions } from './lxdTransport.ts'
import { waitForLxdOperation } from './lxdOperations.ts'
import type { VmProvisionOptions } from './provisionOnHost.ts'
import { ubuntuAptCacheDevice } from './ubuntuAptCache.ts'
import { vmSetupUserData } from './vmSetupUserData.ts'

const starterKey = 'user.hanasand.sandbox_template'
const revision = createHash('sha256').update(JSON.stringify(sandboxStarter)).digest('hex')
const projectHealth = `cloud-init status | grep -qx 'status: done'
systemctl is-active --quiet hanasand-nextjs.service
curl --max-time 3 -fsS http://127.0.0.1:3000/ >/dev/null`

export function matchesStarter(plan: VmProvisionOptions) {
    return plan.os === 'ubuntu-24.04' && plan.resources?.cpu === '2' && plan.resources.memory === '4GiB'
        && plan.resources.disk === '20GiB' && plan.services?.length === 1 && plan.services[0] === 'nodejs'
        && !plan.aptPackages?.length && !plan.websiteHtml && !plan.minecraftAddons?.length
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

const health = `cloud-init status | grep -qx 'status: done'
grep -q '^Running' /var/lib/hanasand-vm-setup/status
systemctl is-active --quiet nginx
curl --max-time 2 -fsS http://127.0.0.1/ >/dev/null`

// All variable data is passed as arguments. This machine has never belonged to
// another tenant. Once reserved it is permanently excluded from replenishment.
const renameGuest = `old=$1
name=$2
state=/var/lib/hanasand-vm-setup/status
printf 'Provisioning\\tPublishing website\\n' > "$state"
test "$(id -u "$old")" = 1000
! getent passwd "$name" >/dev/null || exit 1
usermod -l "$name" -d "/home/$name" -m "$old"
groupmod -n "$name" "$old"
hostname "$name"
printf '%s\\n' "$name" > /etc/hostname
sed -i "s/^127[.]0[.]1[.]1 .*/127.0.1.1 $name $name/" /etc/hosts
printf 'preserve_hostname: true\\nmanage_etc_hosts: false\\n' > /etc/cloud/cloud.cfg.d/99-hanasand-hostname.cfg
sed -i "s/$old/$name/g" /var/lib/cloud/instance/cloud-config.txt
`
const assignProject = `systemctl stop hanasand-nextjs.service
${renameGuest}
sed -i "s/$old/$name/g" /etc/systemd/system/hanasand-nextjs.service
systemctl daemon-reload
systemctl start hanasand-nextjs.service
curl -fsS --retry 10 --retry-connrefused --retry-delay 1 --max-time 3 http://127.0.0.1:3000/ >/dev/null
printf 'Running\\tSetup complete\\n' > "$state"`
const configure = `${renameGuest}
if [[ -n "$3" ]]; then
    root=/usr/share/nginx/html
    file=$(mktemp "$root/.index.XXXXXXXX")
    printf '%s' "$3" | base64 -d > "$file"
    chmod 0644 "$file"
    chown nginx:nginx "$file"
    mv -fT "$file" "$root/index.html"
    curl --max-time 2 -fsS http://127.0.0.1/ | cmp - "$root/index.html"
else
    curl --max-time 2 -fsS http://127.0.0.1/ >/dev/null
fi
printf 'Running\\tSetup complete\\n' > "$state"`

function spare(vm: LxdInstance) {
    return vm.type === 'virtual-machine' && reserveName.test(vm.name) && !vm.config?.[claimKey]
        && !vm.config?.['user.hanasand.delete_after'] && !vm.config?.['user.hanasand.setup_plan']
        && ['building', 'ready'].includes(vm.config?.[poolKey] || '')
}

export async function claimNginx(name: string, options: VmProvisionOptions, hash: string) {
    const project = matchesStarter(options)
    if (!target || config.lxd_project || (!project && !matchesNginxPlan(options)) || !/^[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(name)
        || reserveName.test(name) || ['root', 'nobody'].includes(name)) return false
    const vm = await withDatabaseAdvisoryLock(poolLock, async () => {
        const pool = await poolInventory()
        if (pool.some(item => item.config?.[claimKey] === name)) throw new Error('VM name is already assigned.')
        const candidate = pool.find(item => spare(item) && item.config?.[poolKey] === 'ready' && item.status === 'Running'
            && (project ? item.config[starterKey] === revision : !item.config[starterKey])
            && item.config['limits.cpu'] === (project ? '2' : '1') && item.config['limits.memory'] === (project ? '4GiB' : '2GiB')
            && item.expanded_devices?.root?.size === (project ? '20GiB' : '10GiB') && Date.parse(item.created_at || '') > Date.now() - lifetime)
        if (!candidate) return
        await change(pathFor(candidate), 'PATCH', { config: {
            [poolKey]: 'assigning', [claimKey]: name, 'user.hanasand.setup_plan': hash,
            [statusKey]: JSON.stringify({ status: 'Provisioning', message: project ? 'Starting Next.js application' : 'Publishing website' }),
        } })
        return candidate
    })
    if (!vm) return false
    const ok = await exec(vm, project ? assignProject : configure, vm.name, name, Buffer.from(options.websiteHtml || '').toString('base64')).catch(() => false)
    await change(pathFor(vm), 'PATCH', { config: {
        [poolKey]: 'assigned', [statusKey]: JSON.stringify(ok ? { status: 'Running', message: 'Setup complete' }
            : { status: 'Error', message: 'VM assignment failed.' }),
    } })
    clearPoolLookup()
    if (!ok) throw new Error('VM assignment failed.')
    return true
}

async function buildReserve(project: boolean) {
    const name = 'warmv-' + randomBytes(3).toString('hex')
    const profile = (await request<LxdInstance>('/1.0/profiles/default')).metadata
    const pool = profile.devices?.root?.pool
    if (!pool) throw new Error('No default root storage pool.')
    await change('/1.0/instances', 'POST', {
        name, type: 'virtual-machine', profiles: ['default'],
        devices: { ...ubuntuAptCacheDevice('ubuntu-24.04'), root: { type: 'disk', path: '/', pool, size: project ? '20GiB' : '10GiB' } },
        config: { [poolKey]: 'building', 'limits.cpu': project ? '2' : '1', 'limits.memory': project ? '4GiB' : '2GiB',
            ...(project ? { [starterKey]: revision } : {}),
            'cloud-init.user-data': vmSetupUserData(name, project
                ? { services: ['nodejs'], nextjsProjectFiles: sandboxStarter } : { services: ['nginx'] }) },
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
            } else if (vm.status === 'Running' && vm.config?.[poolKey] === 'building' && await exec(vm, vm.config?.[starterKey] ? projectHealth : health).catch(() => false)) {
                await change(pathFor(vm), 'PATCH', { config: { [poolKey]: 'ready' } })
            }
        }
        const projects = pool.filter(vm => vm.config?.[starterKey])
        if (projects.length < Math.min(target, 2)) await buildReserve(true)
        if (pool.length - projects.length < target) await buildReserve(false)
    })
}
