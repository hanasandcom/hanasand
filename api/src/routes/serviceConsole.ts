import { reservedServiceHostnames } from '../handlers/vms/publicPorts.ts'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { automationReadScope, automationWriteScope } from '#utils/automationAccess.ts'
import { registerAutomationConsole } from './automationConsole.ts'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { vmLifecycleLock } from '#utils/vms/lifecycleLock.ts'
import { ownedTarget } from '#utils/recovery/store.ts'
import { inspect } from '#utils/recovery/inspect.ts'
import { incidentMessages, observations } from '#utils/recovery/incident.ts'
import { requestAiCompletion } from '#utils/ai/client.ts'

async function personal(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    const auth = await tokenWrapper(req, res)
    if (!auth.valid || !auth.id || req.headers['x-impersonation-token'] || req.headers['x-impersonating-id']
        || req.headers['x-api-key'] || ('apiKeyAuth' in req && req.apiKeyAuth) || req.headers['sec-fetch-site'] === 'cross-site') {
        if (!res.sent) res.code(403).send({ error: 'Use your own account.' })
        return
    }
    return auth.id
}

const allowed = `FROM ai_deployments d JOIN vms v ON v.name=d.vm_name AND v.created_at<=d.created_at
    WHERE d.owner_id=$1 AND d.started_by=$1 AND v.owner=$1 AND v.organization_id IS NULL
    AND v.deleted_at IS NULL AND v.delete_after IS NULL`

async function evidence(owner: string, id: string, hours: number) {
    const target = (await run(`SELECT d.vm_name, d.service_name, v.created_at ${allowed} AND d.id=$2
        AND NOT EXISTS (SELECT 1 FROM ai_deployments n WHERE n.vm_name=d.vm_name AND n.service_name=d.service_name
            AND n.id<>d.id AND n.created_at>=d.created_at)`, [owner, id])).rows[0]
    if (!target) return null
    const [history, metrics, policy] = await Promise.all([
        run(`SELECT d.status, d.created_at AS at ${allowed} AND d.vm_name=$2 AND d.service_name=$3
            AND d.created_at>=now()-$4*interval '1 hour' ORDER BY d.created_at DESC LIMIT 10`,
        [owner, target.vm_name, target.service_name, hours]),
        run(`SELECT COUNT(*)::int AS samples, max(created_at) AS latest,
            round(max(cpu_usage_percent)::numeric)::int AS peak_cpu,
            round(max(100.0*ram_used_mb/nullif(ram_total_mb,0)))::int AS peak_ram
            FROM vm_metrics WHERE name=$1 AND created_at >= greatest($2::timestamptz,now()-$3*interval '1 hour')
            AND created_at<=now() AND power_state='on'`, [target.vm_name, target.created_at, hours]),
        run('SELECT failures, restarts, last_check FROM service_recovery WHERE deployment=$1 AND owner_id=$2', [id, owner]),
    ])
    return { launches: history.rows, resources: metrics.rows[0], recovery: policy.rows[0] || null }
}

export function registerServiceConsole(app: FastifyInstance) {
    registerAutomationConsole(app, personal)
    // Bound the cost of guest probes and model calls independently per API worker.
    const recent = new Set<string>()
    function throttle(owner: string, action: string, res: FastifyReply) {
        const key = action + '/' + owner
        if (recent.has(key)) {
            res.code(429).send({ error: 'Please wait 20 seconds between requests.' })
            return true
        }
        recent.add(key)
        setTimeout(() => recent.delete(key), 20000).unref()
        return false
    }

    app.get('/service-console/:id/delivery', async (req,res) => {
        const owner = await personal(req,res)
        if (!owner) return
        const {id} = req.params as {id: string}
        const result = await run(`WITH target AS (
            SELECT d.vm_name,d.service_name ${allowed} AND d.id::text=$2
            AND NOT EXISTS (SELECT 1 FROM ai_deployments n WHERE n.vm_name=d.vm_name
                AND n.service_name=d.service_name AND n.id<>d.id AND n.created_at>=d.created_at)
        ) SELECT d.id,d.status,d.created_at AS started,d.completed_at AS finished
            ${allowed} AND d.created_at>=now()-interval '30 days'
            AND EXISTS (SELECT 1 FROM target WHERE target.vm_name=d.vm_name AND target.service_name=d.service_name)
            ORDER BY d.created_at DESC LIMIT 50`,[owner,id])
        return {history:result.rows}
    })

    app.get('/service-console/applications', async (req, res) => {
        const owner = await personal(req, res)
        if (!owner) return
        const { rows } = await run(`SELECT d.id, d.owner_id AS "ownerId", d.vm_name AS "vmName",
            (SELECT p.name||'.hanasand.com' FROM vm_public_ports p
                WHERE p.vm_name=d.vm_name AND p.route_type='http' AND d.status='running'
                AND p.guest_port::text=substring(d.healthcheck_url from '^http://127[.]0[.]0[.]1:([0-9]+)/')
                AND lower(p.name) <> ALL($2::text[]) AND p.name !~ '^[0-9]+-[a-z0-9-]+$'
                AND NOT EXISTS (SELECT 1 FROM vms collision WHERE lower(collision.name)=lower(p.name))
                ORDER BY p.created_at DESC LIMIT 1) AS website,
            d.service_name AS "serviceName", d.repository_id AS "repositoryId", d.status,
            d.created_at AS "createdAt", d.updated_at AS "updatedAt", d.healthcheck_url AS "healthcheckUrl",
            d.access_policy AS "accessPolicy", CASE WHEN d.access_policy='public_preview' THEN d.preview_url END AS "previewUrl"
            ${allowed} AND NOT EXISTS (SELECT 1 FROM ai_deployments n
                WHERE n.vm_name=d.vm_name AND n.service_name=d.service_name AND n.id<>d.id AND n.created_at>=d.created_at)
            ORDER BY d.created_at DESC`, [owner, reservedServiceHostnames])
        return res.send(rows)
    })

    app.get('/service-console', async (req, res) => {
        const owner = await personal(req, res)
        if (!owner) return
        const [recovery, scaling, backup, permissions, quota] = await Promise.all([
            run(`SELECT deployment, vm, enabled AND expires>now() AS enabled, expires, last_check, outcome, restarts, failures
                FROM service_recovery WHERE owner_id=$1 ORDER BY enabled DESC,last_check DESC NULLS LAST`, [owner]),
            run(`SELECT p.name, p.enabled, p.checked_at, p.note, p.minimum,p.maximum FROM vm_cpu_autoscaling p
                JOIN vms v ON v.name=p.name AND v.owner=p.vm_owner WHERE p.vm_owner=$1 AND p.organization_id IS NULL
                AND v.organization_id IS NULL AND v.deleted_at IS NULL ORDER BY p.name`, [owner]),
            run(`SELECT p.name, p.enabled, p.checked_at, p.note, p.last_success FROM vm_backup_policies p
                JOIN vms v ON v.name=p.name AND v.owner=p.vm_owner WHERE p.vm_owner=$1 AND p.organization_id IS NULL
                AND v.organization_id IS NULL AND v.deleted_at IS NULL ORDER BY p.name`, [owner]),
            run(`SELECT a.id, o.name AS organization, ${automationWriteScope('a', 'false', '$1')} AS editable
                FROM agent_automations a LEFT JOIN organizations o ON o.id=a.organization_id
                WHERE a.status<>'archived' AND ${automationReadScope('a', 'false', '$1')}`, [owner]),
            run('SELECT count(*)::int AS active FROM agent_automations WHERE owner_id=$1 AND status=\'active\'', [owner]),
        ])
        return {
            permissions: permissions.rows, active: quota.rows[0].active,
            recovery: recovery.rows, scaling: scaling.rows, backup: backup.rows,
        }
    })

    app.post('/service-console/:id/verify', async (req, res) => {
        const owner = await personal(req, res)
        if (!owner) return
        const { id } = req.params as { id: string }
        if (throttle(owner, 'verify', res)) return
        const vm = (await ownedTarget(id, owner))?.vm
        if (!vm) return res.code(409).send({ error: 'Choose the latest running private service on your own VM.' })
        return vmLifecycleLock(vm, async () => {
            const target = await ownedTarget(id, owner)
            if (target?.vm !== vm) return res.code(409).send({ error: 'Deployment changed. Refresh before verifying.' })
            const result = await inspect(vm, target.service, target.port).catch(() => null)
            if (!result || !(await ownedTarget(id, owner))) {
                return res.code(409).send({ error: 'Could not verify a single live Compose service with a Docker health check.' })
            }
            const { state, streak, seconds, restarts } = result.sample
            return { state, streak, seconds, restarts, checkedAt: new Date() }
        })
    })

    app.post('/service-console/:id/investigate', { bodyLimit: 1024 }, async (req, res) => {
        const owner = await personal(req, res)
        if (!owner) return
        const { id } = req.params as { id: string }
        if (throttle(owner, 'report', res)) return
        const signals = await evidence(owner, id, observations(req.body).hours)
        if (!signals) return res.code(409).send({ error: 'Choose the latest deployment on your personal VM.' })
        const report = await requestAiCompletion(incidentMessages(req.body, signals), 18000, 650).catch(() => null)
        return { signals, report: report?.trim().slice(0, 5000) || null, capturedAt: new Date() }
    })
}
