import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import run, { tryWithDatabaseAdvisoryLock } from '#db'
import config from '#constants'
import { requireVmAccess } from '#utils/vms/access.ts'
import { requestedContentOrganization } from '#utils/contentOrganization.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { getLocalLxdInstance } from '#utils/vms/lxd.ts'
import { reserveName } from '#utils/vms/nginxInstances.ts'
import { warmReserve } from '#utils/vms/warmReserve.ts'
import { listSnapshots, runSnapshot } from '#utils/vms/snapshotHost.ts'
import { eligible, snapshotScope, stopped, validatePlan, type SnapshotRequest } from '#utils/vms/snapshotPlan.ts'

export function registerSnapshots(fastify: FastifyInstance) {
    fastify.get('/vm/:id/snapshots', snapshots)
    fastify.post('/vm/:id/snapshots', snapshots)
}

async function snapshots(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    if ('apiKeyAuth' in req && req.apiKeyAuth || req.headers['x-impersonation-token'] || req.headers['x-impersonating-id']) {
        return res.code(403).send({ error: 'Use your own signed-in account.' })
    }
    const { id } = req.params as { id: string }
    if (!/^[a-z][\w-]{0,62}$/i.test(id) || reserveName.test(id) || warmReserve.test(id)) {
        return res.code(400).send({ error: 'Choose a VM.' })
    }
    const actor = await requireVmAccess(req, res, id, false, true)
    if (!actor) return
    const name = actor.name
    const org = requestedContentOrganization(req)
    // Lifecycle access alone is insufficient for disk history. Restrict to the owner in the original workspace.
    const allowed = async () => (await run(`
        SELECT 1 FROM vms WHERE name = $1 AND owner = $2 AND primary_host = $3
        AND organization_id IS NOT DISTINCT FROM $4 AND deleted_at IS NULL AND delete_after IS NULL
        AND (organization_id IS NULL OR EXISTS (SELECT 1 FROM organization_members m JOIN organizations o ON o.id=m.organization_id
            WHERE o.status='active' AND
            m.organization_id = vms.organization_id AND m.user_id = $2 AND m.status = 'active' AND m.role IN ('owner','admin')))
    `, [name, actor.id, config.vm_host_id, org])).rows.length === 1
    const verify = async () => { if (!await allowed()) throw new Error('VM ownership or location changed') }
    try {
        if (!await allowed()) return res.code(403).send({ error: 'Snapshots require the VM owner on the primary host.' })
        const vm = await getLocalLxdInstance(name)
        if (!eligible(vm)) return res.code(409).send({ error: 'This VM or its attached devices do not support snapshots.' })
        const scope = snapshotScope(vm, actor.id, org)
        const subject = 'snapshot-' + scope
        if (req.method === 'GET') {
            const latest = await run(`SELECT event_type, outcome, created_at FROM system_events
                WHERE subject_id = $1 AND object_id = $2 AND actor_id = $3 AND event_type LIKE 'vm.snapshot.%'
                ORDER BY created_at DESC, id DESC LIMIT 1`, [subject, name, actor.id])
            const last = latest.rows[0]
            const rows = await listSnapshots(name, scope)
            return res.send({ scope, stopped: stopped(vm), rows, last: last && {
                action: last.event_type.split('.')[2], started: last.event_type.endsWith('.started'),
                failed: last.outcome === 'failed', time: last.created_at,
            } })
        }

        const input = req.body as SnapshotRequest
        const locked = await tryWithDatabaseAdvisoryLock('vm-lifecycle:' + name.toLowerCase(), async () => {
            await verify()
            const live = await getLocalLxdInstance(name)
            if (!stopped(live) || snapshotScope(live, actor.id, org) !== scope) {
                res.code(409).send({ error: 'Shut the VM down fully and refresh before changing snapshots.' })
                return
            }
            const problem = validatePlan(input, scope, name, await listSnapshots(name, scope))
            if (problem) {
                res.code(409).send({ error: problem })
                return
            }
            const audit = (phase: 'started' | 'completed' | 'failed') => recordSystemEvent(req, {
                actionType: 'vm.snapshot.' + input.action + '.' + phase, actorId: actor.id, targetType: 'vm',
                targetId: name, organizationId: org, entityId: subject,
                context: { snapshot: input.action === 'create' ? null : input.snapshot },
                outcome: phase === 'failed' ? 'failed' : 'success',
            })
            await audit('started')
            // Return before the HTTP proxy deadline, but retain the session lock through LXD completion.
            res.code(202).send({ accepted: true })
            try {
                await runSnapshot(input, name, verify, org, actor.id)
                await audit('completed')
            } catch (error) {
                req.log.warn({ err: error, name }, 'VM snapshot operation could not be confirmed')
                await audit('failed')
            }
        })
        if (!locked.acquired) return res.code(409).send({ error: 'Another VM operation is running. Refresh shortly.' })
    } catch (error) {
        req.log.warn({ err: error, name }, 'VM snapshot request failed')
        if (!res.sent) return res.code(503).send({ error: 'Snapshot state unavailable. Refresh before retrying.' })
    }
}
