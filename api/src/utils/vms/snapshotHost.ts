import { getLocalLxdInstance, lxdRequest, refreshLocalLxdDetails, waitForLxdOperation } from './lxd.ts'
import type { LxdInstance } from './lxdDetails.ts'
import { invalidateLiveVmStatus } from './status.ts'
import {
    applySnapshot, compatible, requireRestorePool, snapshotScope, stopped, visibleSnapshots, type Snapshot, type SnapshotRequest,
} from './snapshotPlan.ts'

const path = (name: string) => '/1.0/instances/' + encodeURIComponent(name)

export async function listSnapshots(name: string, scope: string) {
    const result = await lxdRequest<Snapshot[]>(path(name) + '/snapshots?recursion=1')
    if (!Array.isArray(result.metadata)) throw new Error('Snapshot listing failed')
    return visibleSnapshots(result.metadata, scope)
}

async function change(url: string, method: string, body?: unknown, ifMatch?: string) {
    const result = await lxdRequest(url, { method, body, ifMatch })
    if (!result.operation && result.status_code !== 200) throw new Error('Operation not acknowledged')
    await waitForLxdOperation(result.operation, 3600)
}

export async function runSnapshot(input: SnapshotRequest, name: string, verify: () => Promise<void>, org: string | null, owner: string) {
    const base = path(name)
    const snapshots = base + '/snapshots'
    const current = async () => {
        await verify()
        const vm = await getLocalLxdInstance(name)
        if (!stopped(vm) || snapshotScope(vm, owner, org) !== input.scope) throw new Error('VM changed')
        return vm
    }
    let etag: string | undefined
    await applySnapshot(input, {
        async check() {
            const vm = await current()
            if (input.action === 'restore') {
                const saved = await lxdRequest<LxdInstance>(snapshots + '/' + encodeURIComponent(input.snapshot!))
                if (!vm.etag || !compatible(vm, saved.metadata)) throw new Error('Settings changed')
                await requireRestorePool(vm, async pool => {
                    const result = await lxdRequest<{ name: string, driver: string }>('/1.0/storage-pools/' + encodeURIComponent(pool))
                    return result.metadata
                })
                etag = vm.etag
            }
        },
        async save(id) {
            await change(snapshots, 'POST', { name: id, stateful: false, expires_at: '0001-01-01T00:00:00Z' })
            const rows = await listSnapshots(name, input.scope)
            if (!rows.some(row => row.id === id)) throw new Error('Could not verify recovery point')
        },
        async remove(id) {
            await change(snapshots + '/' + encodeURIComponent(id), 'DELETE')
            if ((await listSnapshots(name, input.scope)).some(row => row.id === id)) throw new Error('Snapshot remains')
        },
        async restore(id) {
            try {
                await change(base, 'PUT', { restore: id, stateful: false }, etag)
                await current()
                await refreshLocalLxdDetails(name)
            } finally { invalidateLiveVmStatus(name) }
        },
    })
}
