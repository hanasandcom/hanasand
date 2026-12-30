import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { requestedContentOrganization } from '#utils/contentOrganization.ts'
import { requireVmAccess } from '#utils/vms/access.ts'
import { inspectScalingVm, localScalingAvailable, scalingAccess, scalingHost } from '#utils/vms/autoscaleHost.ts'
import { parseBounds } from '#utils/vms/autoscalePolicy.ts'
import { vmLifecycleLock } from '#utils/vms/lifecycleLock.ts'

async function settings(req: FastifyRequest, res: FastifyReply) {
    const { id } = req.params as { id: string }
    if (!/^[a-z][a-z0-9-]{0,61}[a-z0-9]$/.test(id) || id.startsWith('preview-')) {
        return res.status(400).send({ error: 'Unsupported machine name.' })
    }
    if (req.headers['x-impersonation-token'] || req.headers['x-impersonating-id'] || req.headers['x-api-key']
        || (req as FastifyRequest & { apiKeyAuth?: unknown }).apiKeyAuth) {
        return res.status(403).send({ error: 'Use your own account to manage autoscaling.' })
    }
    const viewer = await requireVmAccess(req, res, id, false, true)
    if (!viewer) return
    const { name, id: actor } = viewer
    const org = requestedContentOrganization(req)
    res.header('Cache-Control', 'no-store')
    return vmLifecycleLock(name, async () => {
        const vm = await scalingAccess(name, actor, org)
        if (!vm?.owner) return res.status(403).send({ error: 'Requires a machine owner or workspace administrator.' })
        if (req.method === 'PUT') {
            const body = req.body as { enabled?: boolean } | null
            if (body?.enabled === false) {
                await run('UPDATE vm_cpu_autoscaling SET enabled=false, note=\'Disabled by manager.\' WHERE name=$1', [name])
            } else {
                const bounds = parseBounds(body)
                if (!bounds || body?.enabled !== true) {
                    return res.status(400).send({ error: 'Choose two increasing whole CPU limits between 1 and 32.' })
                }
                if (!localScalingAvailable() || vm.primary_host !== scalingHost || vm.failover_enabled) {
                    return res.status(409).send({ error: 'Requires a local machine with failover off.' })
                }
                const live = await inspectScalingVm(name).catch(() => null)
                if (!live?.running || !Number.isFinite(live.boot) || live.count < bounds.minimum || live.count > bounds.maximum) {
                    return res.status(409).send({ error: 'Choose limits including the running VM’s current unpinned CPU count.' })
                }
                await run(`
                    INSERT INTO vm_cpu_autoscaling
                        (name,actor,vm_owner,organization_id,host,identity,minimum,maximum,enabled,note)
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true,'Waiting for fresh readings.')
                    ON CONFLICT (name) DO UPDATE SET actor=$2, vm_owner=$3, organization_id=$4, host=$5,
                        identity=$6, minimum=$7, maximum=$8, enabled=true, enabled_at=now(), checked_at=NULL,
                        note=excluded.note,
                        last_action=CASE WHEN vm_cpu_autoscaling.vm_owner=$3
                            AND vm_cpu_autoscaling.organization_id IS NOT DISTINCT FROM $4
                            THEN vm_cpu_autoscaling.last_action END
                `, [name, actor, vm.owner, org, scalingHost, live.identity, bounds.minimum, bounds.maximum])
            }
        }
        const rows = await run(`
            SELECT enabled, minimum, maximum, checked_at AS "checkedAt", changed_at AS "changedAt",
                last_action AS "lastAction", note FROM vm_cpu_autoscaling
            WHERE name=$1 AND vm_owner=$2 AND organization_id IS NOT DISTINCT FROM $3
        `, [name, vm.owner, org])
        return rows.rows[0] || { enabled: false }
    })
}

export function registerAutoscaling(fastify: FastifyInstance) {
    fastify.get('/vm/:id/autoscaling', settings)
    fastify.put('/vm/:id/autoscaling', settings)
}
