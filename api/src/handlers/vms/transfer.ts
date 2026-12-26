import type { FastifyReply, FastifyRequest } from 'fastify'
import { setTimeout as delay } from 'node:timers/promises'
import run from '#db'
import config from '#constants'
import { requireVmAccess } from '#utils/vms/access.ts'
import { requestedContentOrganization } from '#utils/contentOrganization.ts'
import { hasHanasandInternalPageAccess } from '#utils/auth/organizationPageAccess.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { vmLifecycleLock } from '#utils/vms/lifecycleLock.ts'
import { getLocalLxdInstance, lxdRequest, provisionLocalLxdInstance, updateLocalLxdConfig } from '#utils/vms/lxd.ts'
import { scheduleVmDeletion } from '#utils/vms/deletion.ts'
import { cloneDisk, diskClonePlan } from '#utils/vms/diskClone.ts'
import { transferHome } from '#utils/vms/homeTransfer.ts'
import { invalidateLiveVmStatus, localVmStatus } from '#utils/vms/status.ts'
import { reserveName } from '#utils/vms/nginxInstances.ts'
import { warmReserve } from '#utils/vms/warmReserve.ts'
import { normalizeProvisionOptions } from './post.ts'
import { notifyDeletion } from './delete.ts'

const validName = (value: unknown): value is string => typeof value === 'string'
    && /^[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(value) && !['root', 'nobody'].includes(value)
    && !reserveName.test(value) && !warmReserve.test(value)

export async function verifiedTransfer(copy: () => Promise<string>, verify: () => Promise<void>) {
    const receipt = await copy()
    if (receipt !== 'compatible' && receipt !== 'converted') throw new Error('Copy not verified')
    await verify()
    return receipt
}

export default async function transferVM(req: FastifyRequest, res: FastifyReply) {
    const { id } = req.params as { id: string }
    const actor = await requireVmAccess(req, res, id, false, true)
    if (!actor) return
    const source = actor.name
    const org = requestedContentOrganization(req)
    const { name, os, resources, mode, confirmation } = (req.body || {}) as Record<string, unknown>
    const clone = mode === 'duplicate'
    if (!validName(name) || source.toLowerCase() === name || (!clone && typeof os !== 'string')
        || !/^[a-zA-Z][a-zA-Z0-9_-]{0,62}$/.test(source) || warmReserve.test(source) || reserveName.test(source)
        || (mode !== 'switch' && mode !== 'migrate' && !clone) || mode === 'switch' && confirmation !== source) {
        return res.status(400).send({ error: 'Check the source, destination and confirmation.' })
    }
    if (mode === 'switch' && !actor.admin) return res.status(403).send({ error: 'Administrator access required.' })
    const options = normalizeProvisionOptions(clone ? undefined : os, clone ? undefined : resources,
        [], false, undefined, undefined, undefined, undefined)
    if (!options || options.os === 'puredarwin') return res.status(400).send({ error: 'Choose a supported OS and allocation.' })
    const event = { actorId: actor.id, targetType: 'vm', targetId: source, organizationId: org }
    const readSource = async () => {
        const admin = actor.admin && await hasHanasandInternalPageAccess(actor.id)
        if (mode === 'switch' && !admin) return
        return (await run(`SELECT * FROM vms WHERE name = $1 AND deleted_at IS NULL AND delete_after IS NULL
            AND primary_host = $2 AND organization_id IS NOT DISTINCT FROM $3 AND ($4 OR owner = $5)
            AND (organization_id IS NULL OR EXISTS (SELECT 1 FROM organization_members m WHERE
                m.organization_id = vms.organization_id AND m.user_id = $5 AND m.status = 'active' AND m.role IN ('owner','admin')))`,
        [source, config.vm_host_id, org, admin, actor.id])).rows[0]
    }
    const original = await readSource()
    if (!original) return res.status(403).send({ error: 'Check VM ownership, workspace and primary host.' })
    const identity = async (vm: string) => {
        const instance = await getLocalLxdInstance(vm)
        if (instance.type !== 'virtual-machine' || instance.ephemeral || instance.config?.['user.hanasand.desktop'] === 'argon') return
        if (instance.status !== 'Running' && !(clone && instance.status === 'Stopped')) return
        return instance.config?.['volatile.uuid'] || instance.created_at
    }
    const originalId = await identity(source)
    if (!originalId) return res.status(409).send({ error: 'Start the source VM before copying its files.' })
    if (clone) {
        const instance = await getLocalLxdInstance(source)
        try { diskClonePlan(instance, source, name) } catch (error) {
            return res.status(409).send({ error: error instanceof Error ? error.message : 'Cannot copy this disk.' })
        }
    }
    const reserved = await vmLifecycleLock(name, async () => {
        const names = await lxdRequest<string[]>('/1.0/instances')
        if (names.metadata.some(path => path.split('?')[0].split('/').pop()?.toLowerCase() === name)) return false
        return (await run(`INSERT INTO vms (name, owner, created_by, access_users, organization_id, primary_host, created_at)
            SELECT $1, owner, created_by, access_users, organization_id, primary_host, NOW() FROM vms
            WHERE name = $2 AND deleted_at IS NULL AND owner = $3 AND organization_id IS NOT DISTINCT FROM $4
              AND NOT EXISTS (SELECT 1 FROM vms WHERE LOWER(name) = $1)
            ON CONFLICT DO NOTHING RETURNING name`, [name, source, original.owner, org])).rows.length === 1
    })
    if (!reserved) return res.status(409).send({ error: 'Choose an unused VM name.' })
    await recordSystemEvent(req, { ...event, actionType: 'vm.transfer.started', context: { name, mode, os: clone ? undefined : os } })
    void vmLifecycleLock(name, async () => {
        let created = false
        let phase = 'provisioning'
        try {
            const verify = async (targetId?: string) => {
                const current = await readSource()
                if (!current || current.owner !== original.owner || await identity(source) !== originalId
                    || (targetId && await identity(name) !== targetId)) throw new Error('VM or access changed')
                const target = await run(`SELECT 1 FROM vms t JOIN vms s ON s.name = $2
                    WHERE t.name = $1 AND t.deleted_at IS NULL AND t.owner = s.owner AND t.primary_host = s.primary_host
                    AND t.organization_id IS NOT DISTINCT FROM s.organization_id
                    AND t.access_users::jsonb IS NOT DISTINCT FROM s.access_users::jsonb`, [name, source])
                if (!target.rows.length) throw new Error('Destination access changed')
            }
            if (clone) {
                phase = 'disk clone'
                await vmLifecycleLock(source, () => cloneDisk(source, name, verify))
                await recordSystemEvent(req, { ...event, actionType: 'vm.transfer.verified', context: { name, mode, receipt: 'disk' } })
                return
            }
            await provisionLocalLxdInstance(name, options, true)
            created = true
            const deadline = Date.now() + 3600000
            for (;;) {
                const state = await localVmStatus(name)
                if (state.status === 'Running') break
                if (state.status === 'Error' || Date.now() > deadline) throw new Error('Setup failed')
                await delay(3000)
            }
            const targetId = await identity(name)
            if (!targetId) throw new Error('Missing destination identity')
            const copy = async () => {
                phase = 'copy'
                await verify(targetId)
                const receipt = await verifiedTransfer(() => transferHome(source, name), () => verify(targetId))
                phase = 'finalizing'
                await recordSystemEvent(req, { ...event, actionType: 'vm.transfer.verified', context: { name, mode, receipt } })
            }
            if (mode === 'switch') {
                const scheduled = await scheduleVmDeletion(source, confirmation, copy)
                await notifyDeletion(req, scheduled, actor.id)
                await recordSystemEvent(req, { ...event, actionType: 'vm.deletion_scheduled',
                    context: { deleteAfter: scheduled.delete_after } })
            } else await vmLifecycleLock(source, copy)
            await updateLocalLxdConfig(name, { 'user.hanasand.transfer': '' })
        } catch {
            if (created) await updateLocalLxdConfig(name, { 'user.hanasand.transfer': 'failed' }).catch(() => {})
            req.log.error({ name, source, phase }, 'VM transfer did not finish')
            await recordSystemEvent(req, { ...event, actionType: 'vm.transfer.failed', outcome: 'failed', context: { phase, name } })
        } finally {
            invalidateLiveVmStatus(source)
            invalidateLiveVmStatus(name)
        }
    }).catch(() => req.log.error({ name }, 'VM transfer lock or reporting failed'))
    return res.status(202).send({ name, message: 'Transfer queued. Monitor the destination in Virtual machines.' })
}
