import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import run, { tryWithDatabaseAdvisoryLock } from '#db'
import { requestedContentOrganization } from '#utils/contentOrganization.ts'
import { requireVmAccess } from '#utils/vms/access.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { reserveName } from '#utils/vms/nginxInstances.ts'
import { warmReserve } from '#utils/vms/warmReserve.ts'
import { lxdRequest, refreshLocalLxdDetails, waitForLxdOperation } from '#utils/vms/lxd.ts'
import { stopped } from '#utils/vms/snapshotPlan.ts'
import { currentSize, increase, retentionChoices } from '#utils/vms/backupPlan.ts'
import { archiveAvailable, backupTarget } from '#utils/vms/backupScheduler.ts'

export function registerVmBackups(app: FastifyInstance) {
    app.get('/vm/:id/backups', settings)
    app.put('/vm/:id/backups', settings)
}

type Input = {
    action: 'policy' | 'increase', identity: string, confirmation: string, enabled: boolean, archive: boolean,
    retention: number, memory: number, disk: number, previousMemory: number, previousDisk: number,
}

async function settings(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    const { id } = req.params as { id: string }
    if (!/^[a-z][\w-]{0,62}$/i.test(id) || id.startsWith('preview-') || reserveName.test(id) || warmReserve.test(id)) {
        return res.code(400).send({ error: 'Choose an independent VM.' })
    }
    if (('apiKeyAuth' in req && req.apiKeyAuth) || req.headers['x-impersonation-token'] || req.headers['x-impersonating-id']
        || req.headers['sec-fetch-site'] === 'cross-site') return res.code(403).send({ error: 'Use your own account.' })
    const actor = await requireVmAccess(req, res, id, false, true)
    if (!actor) return
    const { name, id: owner } = actor
    const org = requestedContentOrganization(req)
    const read = async () => {
        const current = await backupTarget(name, owner, org)
        if (!current) return res.code(403).send({ error: 'Requires the VM owner on the primary host with failover off.' })
        const { vm, identity } = current
        const archiveReady = await archiveAvailable(vm).catch(() => false)
        const body = req.body as Input | undefined
        if (req.method === 'PUT') {
            if (!body || body.identity !== identity || body.confirmation !== name) {
                return res.code(409).send({ error: 'Refresh and type the VM name to confirm.' })
            }
            const audit = (action: string, context: Record<string, unknown>) => recordSystemEvent(req, {
                actionType: action, actorId: owner, targetType: 'vm', targetId: name,
                organizationId: org, entityId: 'backup-' + identity, context, outcome: 'success',
            })
            if (body.action === 'increase') {
                const patch = increase(vm, body.memory, body.disk)
                const size = currentSize(vm)
                if (!patch || !stopped(vm) || !vm.etag || !size || size.disk !== body.previousDisk || size.memory !== body.previousMemory) {
                    return res.code(409).send({ error: 'Refresh and choose a larger size on a fully stopped VM.' })
                }
                await audit('vm.increase.requested', { memory: body.memory, disk: body.disk })
                const result = await lxdRequest('/1.0/instances/' + encodeURIComponent(name), {
                    method: 'PATCH', body: patch, ifMatch: vm.etag,
                })
                await waitForLxdOperation(result.operation, 120)
                const refreshed = await backupTarget(name, owner, org)
                const after = refreshed && currentSize(refreshed.vm)
                if (refreshed?.identity !== identity || after?.memory !== body.memory || after.disk !== body.disk) {
                    throw Error('Cannot verify allocation')
                }
                await refreshLocalLxdDetails(name)
                await audit('vm.increase.completed', after)
            } else if (body.action === 'policy' && typeof body.enabled === 'boolean' && typeof body.archive === 'boolean'
                && retentionChoices.includes(body.retention) && (!body.enabled || !body.archive || archiveReady)) {
                const { enabled, retention, archive } = body
                await audit('vm.backup.policy.requested', { enabled, retention, archive })
                await run(`INSERT INTO vm_backup_policies (name,vm_owner,organization_id,identity,enabled,retention,archive,note)
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
                    ON CONFLICT (name) DO UPDATE SET vm_owner=$2,organization_id=$3,identity=$4,enabled=$5,
                        retention=$6,archive=$7,note=$8,checked_at=NULL,
                        last_success=CASE WHEN vm_backup_policies.identity=$4 AND vm_backup_policies.archive=$7
                            THEN vm_backup_policies.last_success END`,
                [name, owner, org, identity, enabled, retention, archive, enabled ? 'Scheduled daily.' : 'Disabled. Copies retained.'])
            } else return res.code(400).send({ error: 'Check retention and available archive storage.' })
        }
        const policy = (await run(`SELECT enabled, retention, archive, last_success, checked_at, note FROM vm_backup_policies
            WHERE name=$1 AND identity=$2 AND vm_owner=$3 AND organization_id IS NOT DISTINCT FROM $4`,
        [name, identity, owner, org])).rows[0]
        const live = await backupTarget(name, owner, org)
        if (live?.identity !== identity) return res.code(409).send({ error: 'VM changed. Refresh.' })
        return res.send({ identity, archiveReady, size: currentSize(live.vm), stopped: stopped(live.vm), policy })
    }
    try {
        if (req.method === 'GET') return await read()
        const lock = await tryWithDatabaseAdvisoryLock('vm-lifecycle:' + name.toLowerCase(), read)
        if (!lock.acquired) return res.code(409).send({ error: 'A VM operation is running. Retry shortly.' })
    } catch (error) {
        req.log.warn({ err: error, name }, 'VM settings unavailable')
        if (!res.sent) return res.code(503).send({ error: 'Unable to verify VM settings. Refresh before retrying.' })
    }
}
