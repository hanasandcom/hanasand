import run from '#db'
import config from '#constants'

export async function ensureRecoverySchema() {
    await run(`CREATE TABLE IF NOT EXISTS service_recovery (
        deployment TEXT PRIMARY KEY, owner_id TEXT NOT NULL, vm TEXT NOT NULL, uuid TEXT NOT NULL, container TEXT NOT NULL,
        enabled BOOLEAN NOT NULL, expires TIMESTAMPTZ NOT NULL, next_check TIMESTAMPTZ NOT NULL DEFAULT now(),
        failures INTEGER NOT NULL DEFAULT 0, restarts INTEGER NOT NULL DEFAULT 0, last_restart TIMESTAMPTZ,
        last_check TIMESTAMPTZ, outcome TEXT NOT NULL, revision TEXT NOT NULL, history JSONB NOT NULL DEFAULT '[]'
    )`)
    await run('CREATE INDEX IF NOT EXISTS recovery_due ON service_recovery(next_check) WHERE enabled')
}

export type Recovery = {
    deployment: string, owner_id: string, vm: string, uuid: string, container: string, revision: string,
    failures: number, restarts: number, last_restart: Date | null, expires: Date, outcome: string
}

export async function ownedTarget(deployment: string, owner: string) {
    const row = (await run(`
        SELECT d.vm_name, d.service_name, d.healthcheck_url FROM ai_deployments d
        JOIN vms v ON v.name = d.vm_name AND v.created_at <= d.created_at
        WHERE d.id=$1 AND d.owner_id=$2 AND d.started_by=$2 AND d.status='running' AND d.access_policy='owner_only'
        AND v.owner=$2 AND v.created_by=$2 AND v.organization_id IS NULL AND v.deleted_at IS NULL
        AND v.delete_after IS NULL AND lower(v.primary_host)=lower($3)
        AND coalesce(v.access_users::jsonb,'[]'::jsonb)='[]'::jsonb
        AND NOT EXISTS (SELECT 1 FROM ai_deployments n WHERE n.vm_name=d.vm_name AND n.service_name=d.service_name
            AND n.id<>d.id AND n.created_at>=d.created_at)
    `, [deployment, owner, config.vm_host_id])).rows[0]
    const port = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\//.exec(row?.healthcheck_url || '')?.[1]
    return port ? { vm: String(row.vm_name), service: String(row.service_name), port } : null
}

export async function report(row: Recovery, message: string, failures: number, pause = false, minutes = 1) {
    await run(`UPDATE service_recovery SET last_check=now(), outcome=$3, failures=$4, enabled=enabled AND NOT $5,
        next_check=now()+$6*interval '1 minute', history=CASE WHEN outcome=$3 THEN history ELSE
        jsonb_build_array(jsonb_build_object('at',now(),'event',$3::text)) || (history - 9) END
        WHERE deployment=$1 AND revision=$2`, [row.deployment, row.revision, message, failures, pause, minutes])
}

export async function policyState(id: string, owner: string) {
    return (await run(`SELECT enabled AND expires>now() AS enabled, expires, outcome, last_check, last_restart, restarts, history
        FROM service_recovery WHERE deployment=$1 AND owner_id=$2`, [id, owner])).rows[0] || null
}
