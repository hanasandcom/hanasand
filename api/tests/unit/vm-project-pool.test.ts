import type { VmProvisionOptions } from '../../src/utils/vms/provisionOnHost.ts'
import { beforeEach, expect, mock, test } from 'bun:test'
import { projectHealth } from '../../src/utils/vms/nginxPoolScripts.ts'
import { createHash } from 'node:crypto'
import { sandboxStarter } from '../../src/utils/vms/sandboxStarter.ts'

mock.module('#constants', () => ({ default: { vm_host_id: 'test', lxd_socket_path: '/unused', lxd_project: '' } }))
mock.module('#db', () => ({ withDatabaseAdvisoryLock: async (_key: string, work: () => Promise<unknown>) => work() }))
process.env.VM_NGINX_POOL_SIZE = '1'

const template = {
    name: 'warmv-abc123', type: 'virtual-machine', status: 'Running', created_at: new Date().toISOString(),
    config: {
        'user.hanasand.nginx_pool': 'ready',
        'user.hanasand.sandbox_template': createHash('sha256').update(JSON.stringify(sandboxStarter)).digest('hex'),
        'limits.cpu': '2', 'limits.memory': '4GiB',
    } as Record<string, string>,
    expanded_devices: { root: { size: '20GiB' } },
}
const loginKey = 'user.hanasand.prepared_login'
const poolKey = 'user.hanasand.nginx_pool'
const plan: VmProvisionOptions = {
    os: 'ubuntu-24.04', services: ['nodejs'], nextjsProjectFiles: sandboxStarter,
    resources: { cpu: '2', memory: '4GiB', disk: '20GiB' },
}
let pool: (typeof template)[]
const patches: string[] = []
const commands: string[][] = []
let pending = false
let nameDuringSetup = ''
let script = ''
mock.module('../../src/utils/vms/persistentIpv4.ts', () => ({ reserveIpv4: async () => {} }))
mock.module('../../src/utils/vms/lxdTransport.ts', () => ({
    requestLxdJson: async (_socket: string, path: string, options?: { body: { name?: string, config?: Record<string, string>, command?: string[] } }) => {
        if (path.includes('?recursion')) return { metadata: structuredClone(pool) }
        if (path.includes('/wait?')) return { metadata: { status: 'Success', metadata: { return: 0 } } }
        if (path === '/1.0/profiles/default') return { metadata: { devices: { root: { pool: 'fake' } } } }
        if (path === '/1.0/instances' && options?.body.name) {
            pool.push({ ...structuredClone(template), name: options.body.name, config: options.body.config! })
            return {}
        }
        const guest = pool.find(item => item.name === path.split('/')[3])!
        if (!options) return { metadata: guest }
        if (options.body.command) {
            commands.push(options.body.command)
            script = options.body.command[2]
            pending = await poolAssignmentPending('project1')
            nameDuringSetup = await physicalName('project1')
        }
        if (options.body.config) {
            patches.push(guest.name)
            Object.assign(guest.config, options.body.config)
        }
        return { operation: '/1.0/operations/test' }
    },
}))
const { poolAssignmentPending, physicalName, clearPoolLookup } = await import('../../src/utils/vms/nginxInstances.ts')
const { claimNginx, preparedStarterName, replenishNginx } = await import('../../src/utils/vms/nginxPool.ts')

beforeEach(() => {
    pool = [structuredClone(template)]
    patches.length = commands.length = 0
    clearPoolLookup()
})

test('a cached miss becomes pending while the project is assigned and resolves only after setup', async () => {
    expect(await poolAssignmentPending('project1')).toBe(false)
    expect(await claimNginx('project1', plan, 'hash')).toBe(true)
    expect(pending).toBe(true)
    expect(nameDuringSetup).toBe('project1')
    expect(await physicalName('project1')).toBe(template.name)
    expect(await claimNginx('project2', plan, 'hash')).toBe(false)

    const probe = script.split('systemctl start hanasand-nextjs.service\n')[1]?.split('\nprintf ')[0]
    expect(probe).toBeTruthy()
    const run = (readyAt: number) => Bun.spawnSync(['/bin/bash', '-euc', `
        attempts=0
        sleep() { echo "sleep $1" >&2; }
        curl() {
            attempts=$((attempts+1))
            if [[ $attempts -eq ${readyAt} ]]; then return 0; fi
            return 7
        }
        ${probe}
    `])
    const ready = run(3)
    expect(ready.exitCode).toBe(0)
    expect(ready.stderr.toString()).toBe('sleep 0.1\nsleep 0.1\n')
    expect(run(0).exitCode).not.toBe(0)
})

test('a matching prepared account takes precedence and is claimed once in one patch without guest commands', async () => {
    const second = structuredClone(template)
    second.name = 'warmv-123abc'
    second.config[loginKey] = 'sandbox-123abc'
    pool.push(second)
    expect(await preparedStarterName(plan)).toBe('sandbox-123abc')
    expect(await claimNginx('sandbox-123abc', plan, 'plan-hash')).toBe(true)
    expect(patches).toEqual([second.name])
    expect(commands).toHaveLength(0)
    expect(second.config[poolKey]).toBe('assigned')
    expect(second.config['user.hanasand.setup_plan']).toBe('plan-hash')
    expect(JSON.parse(second.config['user.hanasand.provisioning_state']).status).toBe('Running')
    expect(await physicalName('sandbox-123abc')).toBe(second.name)
    expect(await preparedStarterName(plan)).toBeUndefined()
    await expect(claimNginx('sandbox-123abc', plan, 'again')).rejects.toThrow('already assigned')
    expect(pool[0].config[poolKey]).toBe('ready')
})

test('incorrect login mappings and nonready guests are never used, custom claims rename the real login', async () => {
    pool[0].config[loginKey] = 'sandbox-111111'
    expect(await preparedStarterName(plan)).toBeUndefined()
    expect(await claimNginx('sandbox-111111', plan, 'hash')).toBe(false)
    pool[0].config[loginKey] = 'sandbox-abc123'
    pool[0].config[poolKey] = 'building'
    expect(await preparedStarterName(plan)).toBeUndefined()
    pool[0].config[poolKey] = 'ready'
    expect(await preparedStarterName({ ...plan, aptPackages: ['tree'] })).toBeUndefined()
    expect(await claimNginx('custom-name', plan, 'hash')).toBe(true)
    expect(commands[0].slice(-3)).toEqual(['sandbox-abc123', 'custom-name', ''])
})

test('replenishment installs the prepared identity before verifying it, without changing Nginx logins', async () => {
    pool = []
    await replenishNginx()
    const [project, nginx] = pool
    const login = 'sandbox-' + project.name.slice(6)
    const data = JSON.parse(project.config['cloud-init.user-data'].split('\n').slice(1).join('\n'))
    expect(data.hostname).toBe(login)
    expect(data.users[0].name).toBe(login)
    expect(project.config[loginKey]).toBe(login)
    expect(nginx.config[loginKey]).toBeUndefined()
    expect(await preparedStarterName(plan)).toBeUndefined()
    await replenishNginx()
    expect(commands[0].slice(-3)).toEqual([projectHealth, 'nginx-pool', login])
    expect(await preparedStarterName(plan)).toBe(login)
})

test('health requires the prepared user, home, project owner, hostname, service and HTTP response', () => {
    const run = (failure: string) => Bun.spawnSync(['/bin/bash', '-euc', `
        cloud-init() { echo "status: done"; }
        id() { echo 1000; }
        getent() { echo "login:x:1000:1000::/home/login:/bin/bash"; }
        stat() { echo 1000; }
        hostname() { echo login; }
        systemctl() { echo login; }
        curl() { return 0; }
        ${failure}
        ${projectHealth}
    `, 'probe', 'login']).exitCode
    expect(run('')).toBe(0)
    for (const fn of ['id', 'getent', 'stat', 'hostname', 'systemctl', 'curl']) {
        expect(run(fn + '() { return 1; }')).not.toBe(0)
    }
})

test('a console worker refreshes an unclaimed login without exposing a spare', async () => {
    const name = 'sandbox-abc123'
    const guest = pool[0]
    guest.config[loginKey] = name
    expect(await physicalName(name)).toBe(name)
    expect(await poolAssignmentPending(name)).toBe(false)
    guest.config['user.hanasand.claimed_name'] = name
    guest.config[poolKey] = 'assigned'
    expect(await poolAssignmentPending(name)).toBe(false)
    expect(await physicalName(name)).toBe(guest.name)
})
