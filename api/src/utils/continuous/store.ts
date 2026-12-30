import { createHash } from 'node:crypto'
import run from '#db'
import type { Target, reading } from '../compose/policy.ts'

type Receipt = ReturnType<typeof reading>
export type Watch = {
    owner_id: string, vm: string, service: string, stack: string, scope: string, branch: string, image: string,
    deployment: string, revision: string, enabled: boolean, checked_at: Date|null, outcome: string
}

export async function ensureContinuousSchema() {
    await run(`CREATE TABLE IF NOT EXISTS compose_continuous (
        owner_id TEXT NOT NULL, vm TEXT NOT NULL, service TEXT NOT NULL, stack TEXT NOT NULL,
        scope TEXT NOT NULL, branch TEXT NOT NULL, image TEXT NOT NULL, deployment TEXT NOT NULL,
        revision TEXT NOT NULL, enabled BOOLEAN NOT NULL, checked_at TIMESTAMPTZ,
        outcome TEXT NOT NULL, due TIMESTAMPTZ NOT NULL DEFAULT now(), PRIMARY KEY(owner_id,vm,service)
    )`)
    await run('CREATE INDEX IF NOT EXISTS compose_continuous_due ON compose_continuous(due) WHERE enabled')
}

export async function current(owner: string,target: Pick<Target,'vm'|'service'>,id?: string) {
    const row = (await run(`SELECT d.id,d.repository_id,d.healthcheck_url,d.guarded_release AS receipt
        FROM ai_deployments d JOIN ai_releases r ON r.deployment_id=d.id JOIN vm_details m ON m.name=d.vm_name
        JOIN vms v ON v.name=d.vm_name
        WHERE d.owner_id=$1 AND d.started_by=$1 AND d.vm_name=$2 AND d.service_name=$3
        AND d.status='running' AND d.access_policy='owner_only' AND r.status='current'
        AND r.created_by=$1 AND r.owner_id=$1 AND r.vm_name=d.vm_name AND r.access_policy='owner_only'
        AND d.guarded_release->>'vmCreated'=m.created AND m.created<>''
        AND NOT COALESCE(v.failover_enabled,false) AND vm_user_can_manage(v.name,$1)
        AND ($4::text IS NULL OR d.id=$4)
        AND NOT EXISTS (SELECT 1 FROM ai_deployments n WHERE n.vm_name=d.vm_name AND n.service_name=d.service_name
            AND n.id<>d.id AND n.created_at>=d.created_at) LIMIT 1`, [owner,target.vm,target.service,id ?? null])).rows[0]
    const r = row?.receipt
    if (!r || !row.repository_id || !['staging','production'].includes(r.environment)
        || ![r.branch,r.repo,r.vmCreated].every(s=>typeof s==='string' && s.length>0 && s.length<=255)
        || !/^sha256:[a-f0-9]{64}$/.test(r.image) || !/^[a-f0-9]{40}$/.test(r.revision)
        || !/^[a-f0-9]{64}$/.test(r.configHash)) return null
    const scope=createHash('sha256').update(JSON.stringify([row.repository_id,row.healthcheck_url,r.repo,r.branch,
        r.environment,r.vmCreated,r.configHash])).digest('hex')
    return { scope,id:String(row.id),branch:String(r.branch),revision:String(r.revision),image:String(r.image) }
}

export async function describe(owner: string,target: Target,id: string,state: Receipt) {
    const disabled={enabled:false,eligible:false,branch:null,revision:null,checkedAt:null,outcome:'Off'}
    if (!state.stack) return disabled
    const row=(await run('SELECT * FROM compose_continuous WHERE owner_id=$1 AND vm=$2 AND service=$3 AND stack=$4',
        [owner,target.vm,target.service,state.stack])).rows[0] as Watch|undefined
    const release=await current(owner,target,id)
    return {enabled:row?.enabled ?? false,eligible:!!release && state.ready,branch:row?.enabled ? row.branch : release?.branch ?? null,
        revision:row?.revision ?? null,checkedAt:row?.checked_at ?? null,outcome:row?.outcome ?? 'Off'}
}

export async function follow(owner: string,target: Target,id: string,state: Receipt,enable: boolean) {
    if (!state.stack) return false
    const values=[owner,target.vm,target.service,state.stack]
    if (!enable) {
        const result=await run(`UPDATE compose_continuous SET enabled=false,outcome='Off',checked_at=now()
            WHERE owner_id=$1 AND vm=$2 AND service=$3 AND stack=$4 AND enabled RETURNING vm`,values)
        return !!result.rows.length
    }
    const release=await current(owner,target,id)
    if (!release || !state.ready || !state.plan) return false
    const result=await run(`INSERT INTO compose_continuous(owner_id,vm,service,stack,scope,branch,image,deployment,revision,
            enabled,outcome,checked_at) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,true,'Waiting for next Git deployment',now())
        ON CONFLICT(owner_id,vm,service) DO UPDATE SET stack=$4,scope=$5,branch=$6,image=$7,deployment=$8,
            revision=$9,enabled=true,outcome=excluded.outcome,checked_at=now(),due=now()
        WHERE NOT compose_continuous.enabled OR compose_continuous.stack<>excluded.stack RETURNING vm`,
    [...values,release.scope,release.branch,state.image,id,release.revision])
    return !!result.rows.length
}
