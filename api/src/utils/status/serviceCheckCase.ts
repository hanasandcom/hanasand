import run from '#db'
import { createHash } from 'node:crypto'
import { certificateTarget, checkCertificate } from '../automations.ts'
import type { AutomationRow } from '../automations.ts'
import { recordMonitoringOutcome } from '../monitoringIssues.ts'
import type { MonitorStatus } from './monitorStatus.ts'

type CertificateSnapshot = Awaited<ReturnType<typeof checkCertificate>>
const certificateSnapshots = new Map<string, { expiresAt: number, value: Promise<CertificateSnapshot> }>()

function monitorCertificate(target: URL) {
    const now = Date.now()
    const cached = certificateSnapshots.get(target.origin)
    if (cached && cached.expiresAt > now) return cached.value
    const value = checkCertificate(target, 5_000).catch(() => ({ status: 'invalid' as const, subject: null, issuer: null, expiresAt: null }))
    certificateSnapshots.set(target.origin, { expiresAt: now + 60_000, value })
    return value
}

// Reuse the synthetic result itself so a recovery between polling ticks cannot hide a failure.
export async function recordServiceCheckCase(service: string, checkName: string, result: { status: MonitorStatus, checkedAt: string, latencyMs: number, message: string, checkId?: string }, query = run, record = recordMonitoringOutcome) {
    const publicSearch = service === 'threat-intelligence' && checkName === 'Public search'
    const automationId = publicSearch ? 'monitor-public-search' : `monitor-service-${createHash('sha256').update(JSON.stringify([service, result.checkId || checkName])).digest('hex').slice(0, 24)}`
    // These checks are driven by real monitor results, not a second polling schedule.
    // Keep them active for the health dashboard while leaving next_run_at empty.
    if (!publicSearch) await query(`INSERT INTO agent_automations
        (id, owner_id, organization_id, name, prompt, target_url, monitoring_type, schedule_kind, interval_minutes,
         status, action_type, notify_on, notify_warnings, model_name, notification_destinations, next_run_at)
        SELECT $1, owner_id, organization_id, $2, $3, $4, 'fetch', 'interval', 1,
            'active', 'agent_prompt', 'failure', true, model_name, notification_destinations, NULL
        FROM agent_automations WHERE name = 'Hanasand API' AND status <> 'archived' AND organization_id IS NOT NULL
        ORDER BY created_at LIMIT 1 ON CONFLICT (id) DO NOTHING`,
    [automationId, checkName, `Production health check: ${service} / ${checkName}`, service === 'scheduled-jobs' && result.checkId
        ? `system:cron:${result.checkId}`
        : `https://hanasand.com/api/status?service=${encodeURIComponent(service)}&check=${encodeURIComponent(checkName)}`])
    const automation = (await query('SELECT * FROM agent_automations WHERE id = $1', [automationId])).rows[0] as AutomationRow | undefined
    if (!automation) throw new Error(`Case monitoring is not configured for ${service} / ${checkName}.`)
    const tlsTarget = certificateTarget(automation)
    // Public API monitor rows are updated from synthetic results, not scheduled
    // agent runs, so collect their HTTPS certificate alongside each observation.
    // A TLS failure is a certificate failure but must not suppress the health result.
    const certificate = tlsTarget
        ? await monitorCertificate(tlsTarget)
        : /^http:/i.test(automation.target_url || '') ? { status: 'invalid' as const, subject: null, issuer: null, expiresAt: null } : null
    const id = `${publicSearch ? 'public-search' : automationId}:${result.checkedAt}`
    const failed = result.status === 'down'
    const warning = result.status === 'degraded'
    await query(`
        INSERT INTO agent_automation_runs (id, automation_id, owner_id, status, warning, result, error, provider, started_at, completed_at, duration_ms)
        VALUES ($1, $2, $3, $4, $5, $6, $7, 'synthetic-monitor', $8::timestamptz - ($9 * interval '1 millisecond'), $8, $9)
        ON CONFLICT (id) DO NOTHING
    `, [id, automation.id, automation.owner_id, failed ? 'failed' : 'completed', warning, failed ? null : result.message, failed ? result.message : null, result.checkedAt, result.latencyMs])
    // Keep every sample. A short scraper restart is not a separate incident for each endpoint.
    // Confirm transport failures across monitor ticks, even if the API process restarts.
    const tiTransport = failed && service === 'scheduled-jobs' && result.checkId?.startsWith('ti-')
        && /TI scraper (?:unreachable:|returned 50[234])/.test(result.message)
    let confirmed = true
    if (tiTransport) {
        const recent = await query(`SELECT id, status, error FROM agent_automation_runs
            WHERE automation_id=$1 AND completed_at >= $2::timestamptz - interval '5 minutes'
            ORDER BY completed_at DESC, id DESC LIMIT 3`, [automation.id, result.checkedAt])
        confirmed = recent.rows.length === 3 && recent.rows[0].id === id
            && recent.rows.every(row => row.status === 'failed' && /TI scraper (?:unreachable:|returned 50[234])/.test(row.error || ''))
    }
    if (confirmed && tiTransport) {
        // Match the observation time, even if the rollout finishes while the
        // monitor is recording its result. Never resolve an existing incident here.
        const window = await query(`SELECT 1 AS deploying FROM monitoring_json_snapshots
            WHERE id LIKE 'deploy:ti-scraper:%'
              AND sampled_at <= $1::timestamptz AND $1::timestamptz < expires_at
              AND expires_at <= sampled_at + interval '5 minutes' LIMIT 1`, [result.checkedAt])
        if (window.rows[0]?.deploying === 1) confirmed = false
    }
    if (confirmed) await record(automation, id, failed ? 'failure' : warning ? 'warning' : null, result.message)
    await query(`
        UPDATE agent_automations SET status = 'active', next_run_at = NULL, paused_reason = NULL,
            last_run_at = $2, last_completed_at = $2, last_status = $3,
            last_result = $4, last_error = $5, updated_at = NOW(),
            certificate_status = COALESCE($6, certificate_status),
            certificate_subject = CASE WHEN $6 IS NULL THEN certificate_subject ELSE $7 END,
            certificate_issuer = CASE WHEN $6 IS NULL THEN certificate_issuer ELSE $8 END,
            certificate_expires_at = CASE WHEN $6 IS NULL THEN certificate_expires_at ELSE $9 END,
            run_count = (SELECT COUNT(*) FROM agent_automation_runs WHERE automation_id = $1)
        WHERE id = $1 AND (last_completed_at IS NULL OR last_completed_at <= $2)
    `, [automation.id, result.checkedAt, failed ? 'failed' : warning ? 'warning' : 'completed', failed ? null : result.message, failed ? result.message : null, certificate?.status ?? null, certificate?.subject ?? null, certificate?.issuer ?? null, certificate?.expiresAt ?? null])
}
