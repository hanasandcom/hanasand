import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import run, { withDatabaseAdvisoryLock } from '#db'
import { automationAccessError, automationReadScope, automationWriteScope } from '#utils/automationAccess.ts'
import { normalizeAutomationInput } from '#utils/automations.ts'
import { activeAutomationLimitError } from '../handlers/automationHandlerSupport.ts'
import { loadAutomation } from '../handlers/automationReads.ts'

type Session = (req: FastifyRequest, res: FastifyReply) => Promise<string | undefined>

export function registerAutomationConsole(app: FastifyInstance, personal: Session) {
    app.get('/service-console/history', async (req, res) => {
        const owner = await personal(req, res)
        if (!owner) return
        const { q, page, errors } = req.query as { q?: string, page?: string, errors?: string }
        const offset = Number(page || '1') - 1
        if (!Number.isInteger(offset) || offset < 0 || offset > 999 || (q !== undefined && (typeof q !== 'string' || q.length > 100))) {
            return res.code(400).send({ error: 'Invalid search.' })
        }
        const rows = await run(`
            WITH events AS (
                SELECT r.id, a.id AS ref, a.name AS name, r.started_at AS at, r.status, r.warning, 'monitor' AS kind
                FROM agent_automation_runs r JOIN agent_automations a ON a.id=r.automation_id
                WHERE r.owner_id=$1 AND a.status<>'archived' AND ${automationReadScope('a', 'false', '$1')}
                AND r.started_at>=now()-interval '30 days'
                UNION ALL
                SELECT d.id, d.id, d.service_name || ' · ' || d.vm_name, d.created_at, d.status, false, 'deployment'
                FROM ai_deployments d WHERE d.owner_id=$1 AND d.started_by=$1 AND d.created_at>=now()-interval '30 days'
                UNION ALL
                SELECT s.deployment || '-' || (event->>'at'), s.deployment, s.vm, (event->>'at')::timestamptz,
                    event->>'event', (event->>'event') ~* 'hold|held|pause|fail|unverified|exhausted', 'recovery'
                FROM service_recovery s CROSS JOIN LATERAL jsonb_array_elements(s.history) event
                WHERE s.owner_id=$1 AND (event->>'at')::timestamptz>=now()-interval '30 days'
            )
            SELECT * FROM events WHERE strpos(lower(name || ' ' || status || ' ' || kind || ' ' || id), lower($2))>0
                AND (NOT $3::boolean OR warning OR status IN ('failed','blocked','error'))
            ORDER BY at DESC, kind, id DESC LIMIT 26 OFFSET $4`, [owner, q?.trim() || '', errors === '1', offset * 25])
        return { rows: rows.rows.slice(0, 25), more: offset < 999 && rows.rows.length > 25 }
    })

    app.post('/service-console/automation/:id', async (req, res) => {
        const owner = await personal(req, res)
        if (!owner) return
        const { id } = req.params as { id: string }
        const { status, updatedAt } = (req.body || {}) as { status?: string, updatedAt?: string }
        if ((status !== 'paused' && status !== 'active') || typeof updatedAt !== 'string' || !Number.isFinite(Date.parse(updatedAt))) {
            return res.code(400).send({ error: 'Choose pause or resume.' })
        }
        return withDatabaseAdvisoryLock('automation-status:' + owner, async () => {
            const existing = await loadAutomation(id, owner, false, true)
            if (!existing) return res.code(403).send({ error: 'Only authorized owners can change a schedule.' })
            let next: Date | string | null = null
            if (status === 'active') {
                const limit = await activeAutomationLimitError(owner, id)
                if (limit) return res.code(409).send({ error: limit })
                let input
                try { input = normalizeAutomationInput({ status }, existing) }
                catch { return res.code(409).send({ error: 'Review the schedule and destinations before resuming.' }) }
                const reason = await automationAccessError(input, owner, false)
                if (reason) return res.code(403).send({ error: reason })
                next = input.nextRunAt
                if (!next || Number(new Date(next)) <= Date.now()) {
                    return res.code(409).send({ error: 'Set a future run time before resuming.' })
                }
            }
            const updated = await run(`UPDATE agent_automations a SET status=$3, next_run_at=$4, updated_at=now(),
                paused_reason=CASE WHEN $3='active' THEN NULL ELSE 'Paused by owner' END,
                consecutive_failures=CASE WHEN $3='active' THEN 0 ELSE consecutive_failures END
                WHERE id=$1 AND ${automationWriteScope('a', 'false', '$2')}
                AND status=$5 AND last_status IS DISTINCT FROM 'running'
                AND date_trunc('milliseconds',updated_at)=$6::timestamptz RETURNING id`,
            [id, owner, status, next, status === 'active' ? 'paused' : 'active', new Date(updatedAt)])
            if (!updated.rows.length) return res.code(409).send({ error: 'Schedule changed or running. Refresh before retrying.' })
            return { ok: true }
        })
    })
}
