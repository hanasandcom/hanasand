import config from '#constants'
import run from '#db'
import { vmLifecycleLock } from './lifecycleLock.ts'
import { getLocalLxdInstance, lxdRequest, setLocalLxdInstanceState, waitForLxdOperation } from './lxd.ts'

export const deletionMarker = 'user.hanasand.delete_after'
export const missingInstanceMessage = 'The VM instance was already absent from its host. Its disk cannot be restored.'
const fail = (message: string, statusCode = 409): never => { throw Object.assign(new Error(message), { statusCode }) }

type DeletedVm = {
    name: string; owner: string; organization_id: string | null; primary_host: string; deleted_at: string | null; delete_after: string | null
    deletion_restore: { running: boolean; autostart: string | null; ephemeral: boolean; instanceMissing?: boolean } | null
    deletion_notification_pending?: boolean
}

async function load(name: string) {
    const vm = (await run('SELECT * FROM vms WHERE name = $1', [name])).rows[0] as DeletedVm | undefined
    if (!vm) return fail('VM not found.', 404)
    if (vm.primary_host.toLowerCase() !== config.vm_host_id.toLowerCase()) return fail('Connect to the VM’s primary host to manage deletion.')
    return vm
}

async function finish(operation?: string) {
    if (!operation) return
    const result = await waitForLxdOperation<{ status_code?: number; err?: string }>(operation, 90)
    if (!result) return
    if (result.metadata.err || result.metadata.status_code !== 200) throw new Error(result.metadata.err || 'VM operation did not complete.')
}

async function quarantine(vm: DeletedVm) {
    const instance = await getLocalInstanceIfPresent(vm.name)
    if (!instance) return false
    // An ephemeral instance would otherwise destroy its disk as soon as it stops.
    if (instance.ephemeral || instance.config?.['boot.autostart'] !== 'false' || instance.config?.[deletionMarker] !== String(vm.delete_after)) {
        const result = await lxdRequest(`/1.0/instances/${encodeURIComponent(vm.name)}`, {
            method: 'PATCH', body: { ephemeral: false, config: { ...instance.config, 'boot.autostart': 'false', [deletionMarker]: String(vm.delete_after) } },
        })
        await finish(result.operation)
    }
    if (instance.status?.toLowerCase() === 'stopped') return true
    await setLocalLxdInstanceState(vm.name, 'stop', { tolerateAlready: true })
    if ((await getLocalLxdInstance(vm.name)).status?.toLowerCase() !== 'stopped') throw new Error('VM has not stopped yet.')
    return true
}

async function getLocalInstanceIfPresent(name: string) {
    try {
        return await getLocalLxdInstance(name)
    } catch (error) {
        // An individual GET can fail because of a transient host problem. Confirm absence
        // against LXD's instance list before treating the VM as an already-missing disk.
        const instances = await lxdRequest<Array<{ name?: string }>>('/1.0/instances?recursion=1')
        if (!Array.isArray(instances.metadata) || instances.metadata.some(instance =>
            !instance.name || instance.name.toLowerCase() === name.toLowerCase())) throw error
        return null
    }
}

async function recordFailure(name: string, error: unknown) {
    await run('UPDATE vms SET deletion_error = $2 WHERE name = $1 AND deleted_at IS NOT NULL', [name, error instanceof Error ? error.message : 'VM operation failed.'])
}

export async function scheduleVmDeletion(name: string, confirmation: unknown, beforeSchedule?: () => Promise<void>) {
    if (confirmation !== name) return fail('Type the exact VM name to confirm deletion.', 400)
    return vmLifecycleLock(name, async () => {
        let vm = await load(name)
        if (beforeSchedule) {
            if (vm.deleted_at) return fail('VM already scheduled for deletion.')
            await beforeSchedule()
        }
        let newlyScheduled = false
        if (!vm.deleted_at) {
            const instance = await getLocalInstanceIfPresent(name)
            const saved = instance
                ? { running: instance.status?.toLowerCase() === 'running', autostart: instance.config?.['boot.autostart'] ?? null, ephemeral: instance.ephemeral ?? false }
                : { running: false, autostart: null, ephemeral: false, instanceMissing: true }
            vm = (await run('UPDATE vms SET deleted_at = NOW(), delete_after = NOW() + INTERVAL \'14 days\', deletion_restore = $2::jsonb, deletion_error = $3 WHERE name = $1 RETURNING *', [name, JSON.stringify(saved), instance ? null : missingInstanceMessage])).rows[0]
            newlyScheduled = true
        }
        try {
            if (vm.deletion_restore?.instanceMissing) {
                if (!newlyScheduled && await getLocalInstanceIfPresent(name)) return fail('Instance found. Refresh the VM inventory.')
                const removed = await run(`WITH removed AS (
                    DELETE FROM vms WHERE name = $1 AND owner = $2 AND deleted_at IS NOT NULL
                    AND deletion_restore->>'instanceMissing' = 'true'
                    AND organization_id IS NOT DISTINCT FROM $3 AND primary_host = $4 RETURNING name
                ), cleared AS (DELETE FROM vm_shutdown WHERE name IN (SELECT name FROM removed))
                SELECT name FROM removed`, [name, vm.owner, vm.organization_id, vm.primary_host])
                if (!removed.rows.length) return fail('VM changed. Refresh the VM inventory.')
                return { ...vm, deletion_notification_pending: false }
            }
            const present = await quarantine(vm)
            const error = present ? null : missingInstanceMessage
            return { ...(await run('UPDATE vms SET deletion_error = $2 WHERE name = $1 RETURNING *', [name, error])).rows[0], deletion_notification_pending: newlyScheduled }
        } catch (error) { await recordFailure(name, error); throw error }
    })
}

export async function restoreVm(name: string) {
    return vmLifecycleLock(name, async () => {
        const vm = await load(name)
        if (!vm.deleted_at) return vm
        const eligible = await run('SELECT name FROM vms WHERE name = $1 AND delete_after > NOW()', [name])
        if (!eligible.rows.length) return fail('The recovery period has ended.', 410)
        if (!vm.deletion_restore) return fail('The saved VM configuration is missing.')
        if (vm.deletion_restore.instanceMissing) return fail(missingInstanceMessage, 410)
        const instance = await getLocalInstanceIfPresent(name)
        if (!instance) return fail(missingInstanceMessage, 410)
        try {
            const config = { ...instance.config, 'boot.autostart': vm.deletion_restore.autostart ?? '', [deletionMarker]: '' }
            await finish((await lxdRequest(`/1.0/instances/${encodeURIComponent(name)}`, { method: 'PATCH', body: { config } })).operation)
            if (vm.deletion_restore.running) await setLocalLxdInstanceState(name, 'start', { tolerateAlready: true })
            await finish((await lxdRequest(`/1.0/instances/${encodeURIComponent(name)}`, { method: 'PATCH', body: { ephemeral: vm.deletion_restore.ephemeral } })).operation)
            return (await run('UPDATE vms SET deleted_at = NULL, delete_after = NULL, deletion_restore = NULL, deletion_error = NULL WHERE name = $1 RETURNING *', [name])).rows[0]
        } catch (error) {
            await quarantine(vm).catch(() => {})
            await recordFailure(name, error)
            throw error
        }
    })
}

export async function maintainDeletedVms() {
    await scheduleStoppedAnonymousVms()
    const pending = await run('SELECT name FROM vms WHERE deleted_at IS NOT NULL AND LOWER(primary_host) = LOWER($1)', [config.vm_host_id])
    const failures: string[] = []
    for (const { name } of pending.rows) {
        try {
            await vmLifecycleLock(name, async () => {
                const vm = await load(name)
                if (!vm.deleted_at) return
                const expired = await run('SELECT name FROM vms WHERE name = $1 AND delete_after <= NOW()', [name])
                if (!expired.rows.length) {
                    if (vm.deletion_restore?.instanceMissing) return
                    const present = await quarantine(vm)
                    await run('UPDATE vms SET deletion_error = $2 WHERE name = $1', [name, present ? null : missingInstanceMessage])
                    return
                }
                // Listing distinguishes an already-purged instance from a host/network failure.
                const instances = await lxdRequest<Array<{ name: string }>>('/1.0/instances?recursion=1')
                if (instances.metadata.some(instance => instance.name === name)) {
                    await quarantine(vm)
                    await finish((await lxdRequest(`/1.0/instances/${encodeURIComponent(name)}`, { method: 'DELETE' })).operation)
                    const remaining = await lxdRequest<Array<{ name: string }>>('/1.0/instances?recursion=1')
                    if (remaining.metadata.some(instance => instance.name === name)) throw new Error('VM disk deletion did not complete.')
                }
                await run('DELETE FROM vm_shutdown WHERE name = $1', [name])
                await run('DELETE FROM vms WHERE name = $1 AND owner = $2 AND delete_after <= NOW()', [name, vm.owner])
            })
        } catch (error) { await recordFailure(name, error); failures.push(name) }
    }
    if (failures.length) throw new Error(`Could not finish VM deletion for: ${failures.join(', ')}`)
}

async function scheduleStoppedAnonymousVms() {
    const candidates = await run(`SELECT v.name, v.powered_off_at,
            CASE WHEN LOWER(d.status) = 'stopped' THEN COALESCE(v.powered_off_at, d.last_checked) ELSE NULL END AS stopped_at,
            CASE WHEN LOWER(d.status) = 'stopped' THEN COALESCE(v.powered_off_at, d.last_checked) <= NOW() - INTERVAL '24 hours' ELSE FALSE END AS retention_due
        FROM vms v LEFT JOIN vm_details d ON d.name = v.name
        WHERE v.owner = 'anonymous' AND v.deleted_at IS NULL
          AND LOWER(v.primary_host) = LOWER($1)`, [config.vm_host_id])
    for (const vm of candidates.rows as { name: string; powered_off_at: Date | string | null; stopped_at: Date | string | null; retention_due: boolean }[]) {
        await vmLifecycleLock(vm.name, async() => {
            const instance = await getLocalInstanceIfPresent(vm.name)
            if (!instance) return
            const stopped = instance.status?.toLowerCase() === 'stopped'
            if (!stopped) {
                await run('UPDATE vms SET powered_off_at = NULL WHERE name = $1 AND owner = $2 AND deleted_at IS NULL', [vm.name, 'anonymous'])
                return
            }
            const offAt = vm.powered_off_at || vm.stopped_at || new Date()
            await run('UPDATE vms SET powered_off_at = COALESCE(powered_off_at, $2) WHERE name = $1 AND owner = $3 AND deleted_at IS NULL', [vm.name, offAt, 'anonymous'])
            if (!vm.retention_due) return
            const saved = { running: false, autostart: instance.config?.['boot.autostart'] ?? null, ephemeral: instance.ephemeral ?? false }
            const due = new Date(new Date(offAt).getTime() + 24 * 60 * 60 * 1000)
            const scheduled = await run(`UPDATE vms SET deleted_at = $2, delete_after = $3,
                deletion_restore = $4::jsonb, deletion_error = NULL
                WHERE name = $1 AND owner = 'anonymous' AND deleted_at IS NULL RETURNING *`,
            [vm.name, offAt, due, JSON.stringify(saved)])
            if (scheduled.rows[0]) {
                try {
                    await quarantine(scheduled.rows[0] as DeletedVm)
                } catch (error) {
                    await recordFailure(vm.name, error)
                    throw error
                }
            }
        })
    }
}
