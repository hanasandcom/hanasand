import run from '#db'
import type { AutomationRow } from './automationTypes.ts'
import { pushBrowserTarget } from './browserTarget.ts'
import { runArtifacts } from './automationRunArtifacts.ts'

// Ingest holds the monitor row lock. Commit the job alongside the incident so
// concurrent deliveries and repeated incident readings cannot launch duplicates.
export async function queueIncidentBrowser(query: typeof run, automation: AutomationRow, runId: string) {
    const target = pushBrowserTarget(automation.json_rule)
    if (!target) return
    await query(`UPDATE agent_automation_runs SET check_details = check_details || jsonb_build_object('browserTarget', $3::text, 'browserStatus', 'pending')
        WHERE id=$1 AND automation_id=$2 AND NOT EXISTS (
            SELECT 1 FROM agent_automation_runs WHERE automation_id=$2
            AND started_at > NOW()-INTERVAL '1 hour' AND check_details ? 'browserTarget'
        )`, [runId, automation.id, target])
}

// Recover a lost background task on the regular minute tick. The originating
// run ID remains stable across leases and is the browser idempotency key.
async function dispatch(automation: AutomationRow, target: string) {
    const claim = await run(`UPDATE agent_automation_runs r SET check_details = r.check_details ||
        jsonb_build_object('browserStatus','running','browserLease',NOW()+INTERVAL '3 minutes')
        WHERE r.automation_id=$1 AND r.owner_id=$2 AND r.started_at > NOW()-INTERVAL '1 hour'
        AND r.check_details->>'browserTarget'=$3
        AND (r.check_details->>'browserStatus'='pending' OR (r.check_details->>'browserStatus'='running'
            AND (r.check_details->>'browserLease')::timestamptz < NOW()))
        AND EXISTS (SELECT 1 FROM agent_automations a WHERE a.id=$1 AND a.owner_id=$2
            AND a.status='active' AND a.monitoring_type='push' AND a.json_rule->>'browserTarget'=$3)
        RETURNING r.id`, [automation.id, automation.owner_id, target])
    for (const { id } of claim.rows) {
        let status = 'completed'
        let artifacts
        try {
            const { browserCheck } = await import('./automationBrowser.ts')
            const result = await browserCheck(automation, target, id)
            artifacts = runArtifacts(result.message, result.artifacts)
        } catch {
            status = 'failed'
            artifacts = runArtifacts('Sandbox check failed. Open Sandbox to retry.')
        }
        await run(`UPDATE agent_automation_runs SET artifacts=artifacts || $2::jsonb,
            check_details=(check_details - 'browserLease') || jsonb_build_object('browserStatus',$3::text)
            WHERE id=$1 AND check_details->>'browserStatus'='running'`,
        [id, JSON.stringify(artifacts), status])
    }
}

export function dispatchIncidentBrowser(automation: AutomationRow) {
    const target = pushBrowserTarget(automation.json_rule)
    if (target) void dispatch(automation, target).catch(() => console.error('Incident browser dispatch failed.'))
}
