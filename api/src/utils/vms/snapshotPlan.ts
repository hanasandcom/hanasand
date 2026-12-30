import { createHash, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import type { LxdInstance } from './lxdDetails.ts'

export type Snapshot = { name: string, created_at: string, stateful?: boolean }
export type SnapshotAction = 'create' | 'restore' | 'delete'
export type SnapshotRequest = { action: SnapshotAction, scope: string, snapshot?: string, confirmation?: string }

export function snapshotScope(vm: LxdInstance, owner: string, org: string | null) {
    const uuid = vm.config?.['volatile.uuid']
    if (!uuid || !owner || !vm.name) throw new Error('Missing disk identity')
    return createHash('sha256').update(JSON.stringify([vm.name, uuid, owner, org])).digest('hex').slice(0, 24)
}

export function eligible(vm: LxdInstance) {
    const config = vm.config || {}
    const devices = vm.expanded_devices || vm.devices || {}
    return vm.type === 'virtual-machine' && !vm.ephemeral && !!config['volatile.uuid']
        && !config['user.hanasand.delete_after'] && !config['user.hanasand.transfer']
        && config['user.hanasand.always_running'] !== 'true' && config['user.hanasand.desktop'] !== 'argon'
        && devices.root?.type === 'disk' && devices.root.path === '/' && !devices.root.source
        && Object.entries(devices).every(([name, device]) => name === 'root' || device.type === 'nic'
            || device.type === 'none' || device.type === 'proxy'
            || (name === 'apt-cache' && device.type === 'disk' && device.readonly === 'true'))
}

export function stopped(vm: LxdInstance) {
    return eligible(vm) && vm.status === 'Stopped' && !vm.stateful
}

// Some storage drivers can discard newer snapshots when restoring an older one.
export async function requireRestorePool(vm: LxdInstance, lookup: (name: string) => Promise<{ name?: string, driver?: string } | null>) {
    const pool = (vm.expanded_devices || vm.devices)?.root?.pool
    if (!pool || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(pool)) throw new Error('Unknown root pool')
    const details = await lookup(pool)
    if (details?.name !== pool || details.driver !== 'dir') throw new Error('Unsupported restore pool')
}

// LXD also restores instance settings. Do not roll back credentials, policies, routing or limits with the disk.
export function compatible(vm: LxdInstance, saved: LxdInstance) {
    const settings = (instance: LxdInstance) => Object.fromEntries(
        Object.entries(instance.config || {}).filter(([key]) => !key.startsWith('volatile.'))
    )
    return stopped(vm) && !saved.stateful && !!saved.config && !!saved.devices && !!saved.profiles
        && isDeepStrictEqual(settings(vm), settings(saved)) && isDeepStrictEqual(vm.devices, saved.devices)
        && isDeepStrictEqual(vm.profiles, saved.profiles)
}

export function visibleSnapshots(all: Snapshot[], scope: string) {
    const prefix = 'hs-' + scope + '-'
    return all.filter(s => !s.stateful && s.name.startsWith(prefix)
        && /^(manual|safety|daily)-[a-f0-9]{24}$/.test(s.name.slice(prefix.length)) && Number.isFinite(Date.parse(s.created_at)))
        .map(s => ({ id: s.name, createdAt: s.created_at, safety: s.name.startsWith(prefix + 'safety-') }))
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
}

export function validatePlan(input: SnapshotRequest, scope: string, name: string, rows: ReturnType<typeof visibleSnapshots>) {
    const used = rows.filter(row => !row.id.startsWith('hs-' + scope + '-daily-')).length
    if (!input || input.scope !== scope) return 'Refresh the snapshot list before continuing.'
    if (input.action === 'create') return used < 5 ? '' : 'Keep one slot free for a recovery snapshot. Delete an older copy first.'
    if ((input.action !== 'restore' && input.action !== 'delete') || !rows.some(row => row.id === input.snapshot)) {
        return 'Choose a snapshot from this VM.'
    }
    if (input.confirmation !== name) return 'Enter the VM name to confirm.'
    if (input.action === 'restore' && used >= 6) return 'Delete an older snapshot to make room for a recovery copy.'
    return ''
}

export async function applySnapshot(input: SnapshotRequest, io: {
    check: () => Promise<void>
    save: (id: string) => Promise<void>
    remove: (id: string) => Promise<void>
    restore: (id: string) => Promise<void>
}) {
    await io.check()
    if (input.action === 'delete') return io.remove(input.snapshot!)
    const kind = input.action === 'restore' ? 'safety' : 'manual'
    const id = 'hs-' + input.scope + '-' + kind + '-' + randomUUID().replaceAll('-', '').slice(0, 24)
    await io.save(id)
    if (input.action === 'restore') {
        // Never auto-delete a rollback point, even if the driver refuses an older restore.
        await io.check()
        await io.restore(input.snapshot!)
    }
}
