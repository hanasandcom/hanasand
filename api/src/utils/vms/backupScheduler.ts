import { statfs } from 'node:fs/promises'
import { currentSize } from './backupPlan.ts'
import config from '#constants'
import run, { tryWithDatabaseAdvisoryLock } from '#db'
import { getLocalLxdInstance, lxdRequest, waitForLxdOperation } from './lxd.ts'
import { eligible, snapshotScope, type Snapshot } from './snapshotPlan.ts'
import { dailyName, retentionPlan, separateVolume } from './backupPlan.ts'
import type { LxdInstance } from './lxdDetails.ts'

type Policy = {
    name: string, vm_owner: string, organization_id: string | null, identity: string,
    archive: boolean, retention: number,
}

export async function backupTarget(name: string, owner: string, org: string | null) {
    if (!config.vm_host_id || config.lxd_project || config.vm_host_id === 'staging-disabled') return null
    const authorized = await run(`SELECT 1 FROM vms v WHERE name=$1 AND owner=$2 AND organization_id IS NOT DISTINCT FROM $3
        AND primary_host=$4 AND deleted_at IS NULL AND delete_after IS NULL AND NOT COALESCE(failover_enabled,false)
        AND vm_user_can_manage(v.name,$2) AND (organization_id IS NULL OR EXISTS (
            SELECT 1 FROM organization_members m JOIN organizations o ON o.id=m.organization_id AND o.status='active'
            WHERE m.organization_id=v.organization_id AND m.user_id=$2 AND m.status='active' AND m.role IN ('owner','admin')
        ))`, [name, owner, org, config.vm_host_id])
    if (!authorized.rows.length) return null
    const vm = await getLocalLxdInstance(name)
    if (!eligible(vm)) return null
    return { vm, identity: snapshotScope(vm, owner, org) }
}

export async function archiveAvailable(vm: LxdInstance) {
    const host = await lxdRequest<{config?: Record<string, string>}>('/1.0')
    const pool = (vm.expanded_devices || vm.devices)?.root?.pool
    const destination = host.metadata?.config?.['storage.backups_volume']
    if (!host.metadata?.config || !pool) return false
    if (destination) return separateVolume(pool, destination)
    // A bind mount exposes the daemon archive filesystem. A larger source pool cannot share this filesystem.
    if (config.vm_host_id !== 'inspur' || pool !== 'data') return false
    const size = currentSize(vm)
    if (!size) return false
    const archive = await statfs('/var/snap/lxd/common/lxd/backups')
    const source = await lxdRequest<{ space: { total: number } }>('/1.0/storage-pools/data/resources')
    return source.metadata.space.total > 2 * archive.blocks * archive.bsize
        && archive.bavail * archive.bsize > (size.disk * 2 + 256) * 1024 ** 3
}

async function rotate(policy: Policy, kind: 'snapshots' | 'backups', point: string) {
    const { name, identity, vm_owner, organization_id, retention } = policy
    const verify = async () => {
        const current = await backupTarget(name, vm_owner, organization_id)
        if (!current || current.identity !== identity || current.vm.stateful || !['Stopped', 'Running'].includes(current.vm.status || '')
            || (kind === 'backups' && !await archiveAvailable(current.vm))) throw Error('Target or storage changed')
    }
    const path = '/1.0/instances/' + encodeURIComponent(name) + '/' + kind
    const list = async () => {
        const result = await lxdRequest<Snapshot[]>(path + '?recursion=1')
        if (!Array.isArray(result.metadata)) throw Error('Backup listing unavailable')
        return result.metadata
    }
    await verify()
    if (!(await list()).some(row => row.name === point)) {
        const body = kind === 'backups'
            ? { name: point, instance_only: true, optimized_storage: false }
            : { name: point, stateful: false, expires_at: '0001-01-01T00:00:00Z' }
        const result = await lxdRequest(path, { method: 'POST', body })
        if (!result.operation) throw Error('Backup not acknowledged')
        await waitForLxdOperation(result.operation, 7200)
    }
    const expired = retentionPlan(await list(), identity, point, retention)
    for (const id of expired) {
        await verify()
        const result = await lxdRequest(path + '/' + encodeURIComponent(id), { method: 'DELETE' })
        await waitForLxdOperation(result.operation, 3600)
    }
}

export async function pollVmBackups() {
    if (!config.vm_host_id || config.lxd_project || config.vm_host_id === 'staging-disabled') return
    await tryWithDatabaseAdvisoryLock('scheduled-backup:' + config.vm_host_id, async () => {
        const due = await run(`SELECT p.* FROM vm_backup_policies p JOIN vms v ON v.name=p.name
            WHERE p.enabled AND v.primary_host=$1 AND (p.checked_at IS NULL OR p.checked_at < now()-interval '2 hours')
            AND (p.last_success IS NULL OR p.last_success < now()-interval '24 hours')
            ORDER BY p.checked_at NULLS FIRST LIMIT 4`, [config.vm_host_id])
        for (const row of due.rows as Policy[]) {
            const lock = await tryWithDatabaseAdvisoryLock('vm-lifecycle:' + row.name.toLowerCase(), async () => {
                const claimed = await run(`UPDATE vm_backup_policies SET checked_at=now(), note='Backup started.'
                    WHERE name=$1 AND enabled AND identity=$2 RETURNING *`, [row.name, row.identity])
                const current = claimed.rows[0] as Policy | undefined
                if (!current) return
                let note = 'Daily recovery point verified.'
                let success = false
                try {
                    const point = dailyName(current.identity, new Date())
                    await rotate(current, 'snapshots', point)
                    if (current.archive) {
                        await rotate(current, 'backups', point)
                        note = 'Daily point and separate archive verified.'
                    }
                    success = true
                } catch {
                    note = 'Backup incomplete. Check ownership, VM state and storage. Retrying in two hours.'
                }
                await run(`UPDATE vm_backup_policies SET note=$3, checked_at=now(),
                    last_success=CASE WHEN $4 THEN now() ELSE last_success END WHERE name=$1 AND identity=$2`,
                [current.name, current.identity, note, success])
            })
            if (lock.acquired) break
        }
    })
}

export function startBackups() {
    let running = false
    const timer = setInterval(async () => {
        if (running) return
        running = true
        try { await pollVmBackups() }
        catch { console.error('VM backup queue unavailable') }
        finally { running = false }
    }, 60000)
    timer.unref()
    return () => clearInterval(timer)
}
