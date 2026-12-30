import { createHash } from 'node:crypto'
import run, { tryWithDatabaseAdvisoryLock } from '#db'
import config from '#constants'
import { execute, identity } from './runtime.ts'
import { parseIntent } from './policy.ts'

type Key={vm: string;service: string;engine: string;owner_id: string;scope: string}

export const databaseScope=(owner: string,vm: string,uuid: string,service: string,engine: string)=>
    createHash('sha256').update(JSON.stringify([String(owner),vm,uuid,service,engine])).digest('hex')

export async function ensureDatabaseSchedules() {
    await run(`CREATE TABLE IF NOT EXISTS managed_database_schedules (
        vm TEXT NOT NULL, service TEXT NOT NULL, engine TEXT NOT NULL CHECK(engine IN ('postgres','redis')),
        owner_id TEXT NOT NULL, scope TEXT NOT NULL, enabled BOOLEAN NOT NULL DEFAULT false,
        checked_at TIMESTAMPTZ, last_success TIMESTAMPTZ, note TEXT,
        PRIMARY KEY(vm,service,engine)
    )`)
}
const key=(r: Key)=>[r.vm,r.service,r.engine,r.owner_id,r.scope]
const match='vm=$1 AND service=$2 AND engine=$3 AND owner_id=$4 AND scope=$5'
export async function schedule(r: Key,action: string) {
    if (action==='schedule') {
        await run(`INSERT INTO managed_database_schedules(vm,service,engine,owner_id,scope,enabled,note)
            VALUES($1,$2,$3,$4,$5,true,'Daily backup scheduled.')
            ON CONFLICT(vm,service,engine) DO UPDATE SET owner_id=$4,scope=$5,enabled=true,
                checked_at=NULL,note=EXCLUDED.note,last_success=CASE WHEN managed_database_schedules.scope=$5
                THEN managed_database_schedules.last_success END`,key(r))
    } else if (action==='pause') {
        await run(`UPDATE managed_database_schedules SET enabled=false,note='Paused. Existing copies retained.' WHERE ${match}`,key(r))
    }
    const row=(await run(`SELECT enabled,checked_at,last_success,note FROM managed_database_schedules WHERE ${match}`,key(r))).rows[0]
    return row ? {enabled:row.enabled===true,checked:row.checked_at,last:row.last_success,note:row.note} : null
}
const due=`enabled AND (checked_at IS NULL OR checked_at<now()-interval '2 hours')
    AND (last_success IS NULL OR last_success<now()-interval '24 hours')`

export async function pollDatabaseSchedules() {
    if (!config.vm_host_id || config.lxd_project || config.vm_host_id==='staging-disabled') return
    await tryWithDatabaseAdvisoryLock('scheduled-database:'+config.vm_host_id,async()=>{
        await run(`UPDATE managed_database_schedules p SET enabled=false,note='Ownership changed. Schedule disabled.'
            WHERE p.enabled AND NOT EXISTS (SELECT 1 FROM vms v WHERE v.name=p.vm AND v.owner=p.owner_id
                AND v.organization_id IS NULL AND v.deleted_at IS NULL AND v.delete_after IS NULL)`)
        const rows=await run(`SELECT p.* FROM managed_database_schedules p JOIN vms v ON v.name=p.vm
            WHERE v.primary_host=$1 AND v.owner=p.owner_id AND v.organization_id IS NULL
            AND v.deleted_at IS NULL AND v.delete_after IS NULL
            AND p.enabled AND (p.checked_at IS NULL OR p.checked_at<now()-interval '2 hours')
            AND (p.last_success IS NULL OR p.last_success<now()-interval '24 hours')
            ORDER BY p.checked_at NULLS FIRST LIMIT 4`,[config.vm_host_id])
        for (const r of rows.rows as Key[]) {
            const locked=await tryWithDatabaseAdvisoryLock('vm-lifecycle:'+r.vm,async()=>{
                const op=parseIntent({action:'status',engine:r.engine},r.vm,r.service)
                if (!op) return
                const claimed=await run(`UPDATE managed_database_schedules SET checked_at=now(), note='Checking VM.'
                    WHERE ${match} AND ${due} RETURNING vm`,key(r))
                if (!claimed.rows.length) return
                let success=false
                let note='Waiting for an awake, eligible VM. Retrying in two hours.'
                try {
                    const latest=await run(`SELECT d.id FROM ai_deployments d WHERE d.vm_name=$1 AND d.service_name=$2
                        ORDER BY d.created_at DESC,d.id DESC LIMIT 1`,[r.vm,r.service])
                    const id=latest.rows[0]?.id
                    const eligible=async()=>{
                        const current=id && await target(id,r.owner_id)
                        return current && current.vm===r.vm && current.service===r.service &&
                            databaseScope(r.owner_id,r.vm,await identity(r.vm),r.service,r.engine)===r.scope
                    }
                    if (await eligible()) {
                        note='Backup incomplete. Check storage and database health before retry.'
                        const result=await execute(r.vm,r.scope,{...op,action:'backup'})
                        if (result.state==='ready' && result.backups.length && await eligible()) {
                            success=true
                            note='Daily database copy created on this VM.'
                        }
                    }
                } catch { /* Keep credentials and guest errors out of the policy. */ }
                await run(`UPDATE managed_database_schedules SET checked_at=now(),note=$6,
                    last_success=CASE WHEN $7 THEN now() ELSE last_success END WHERE ${match} AND enabled`,[...key(r),note,success])
            })
            if (locked.acquired) break
        }
    })
}

export function startDatabaseSchedules() {
    let busy=false
    const timer=setInterval(async()=>{
        if (busy) return
        busy=true
        try { await pollDatabaseSchedules() }
        catch { console.error('Database schedule queue unavailable') }
        finally { busy=false }
    },60000)
    timer.unref()
    return ()=>clearInterval(timer)
}

export async function target(id: string, owner: string) {
    const r=(await run(`SELECT d.vm_name AS vm,d.service_name AS service,v.created_at::text AS created
        FROM ai_deployments d JOIN vms v ON v.name=d.vm_name AND v.created_at<=d.created_at
        WHERE d.id=$1 AND d.owner_id=$2 AND d.started_by=$2 AND d.access_policy='owner_only'
          AND v.owner=$2 AND v.created_by=$2 AND v.organization_id IS NULL AND v.deleted_at IS NULL
          AND NOT COALESCE(v.failover_enabled,false) AND vm_user_can_manage(v.name,$2)
          AND v.delete_after IS NULL AND lower(v.primary_host)=lower($3)
          AND coalesce(v.access_users::jsonb,'[]'::jsonb)='[]'::jsonb
          AND NOT EXISTS (SELECT 1 FROM ai_deployments n WHERE n.vm_name=d.vm_name
            AND n.service_name=d.service_name AND n.id<>d.id AND n.created_at>=d.created_at)`,
    [id,owner,config.vm_host_id])).rows[0]
    if (r) return {vm:String(r.vm),service:String(r.service),created:String(r.created)}
}
