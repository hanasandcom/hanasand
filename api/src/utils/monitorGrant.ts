import {createHash,randomBytes} from 'node:crypto'
import run from '#db'
import type {FastifyInstance} from 'fastify'
import {browserTarget} from './browserTarget.ts'

const digest=(token: string)=>createHash('sha256').update(token).digest('hex')

export async function issueMonitorGrant(id: string,automation: string,owner: string,target: string,session: string){
    const token=randomBytes(32).toString('hex')
    const issued=await run(`UPDATE agent_automation_runs r SET check_details=COALESCE(r.check_details,'{}'::jsonb) ||
        jsonb_build_object('monitorGrant',$4::text,'monitorSession',$5::text,'monitorExpiry',now()+interval '30 seconds')
        FROM agent_automations a WHERE r.id=$1 AND r.automation_id=$2 AND r.owner_id=$3
        AND a.id=r.automation_id AND a.owner_id=r.owner_id AND a.status='active'
        AND ((a.monitoring_type='browser' AND a.target_url=$6 AND r.status='running')
        OR (a.monitoring_type='push' AND a.json_rule->>'browserTarget'=$6 AND r.check_details->>'browserStatus'='running'))
        RETURNING r.id`,[id,automation,owner,digest(token),session,target])
    if(!issued.rows.length)throw new Error('Browser monitor is no longer active.')
    return token
}

export function registerMonitorGrants(app: FastifyInstance){
    app.post('/internal/monitor-browser-grants',{bodyLimit:2048},async(req,reply)=>{
        const input=req.body as Record<string,unknown>|null
        const token=input?.grant, session=input?.run, target=browserTarget(input?.target)
        if(!target||typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||typeof session!=='string'||!/^regular-[a-f0-9-]{36}$/.test(session))return reply.code(403).send()
        const result=await run(`UPDATE agent_automation_runs r SET check_details=r.check_details-'monitorGrant'-'monitorExpiry'
            FROM agent_automations a WHERE r.started_at>now()-interval '2 hours'
            AND r.check_details->>'monitorSession'=$1 AND r.check_details->>'monitorGrant'=$2
            AND (r.check_details->>'monitorExpiry')::timestamptz>now()
            AND a.id=r.automation_id AND a.owner_id=r.owner_id AND a.status='active'
            AND ((a.monitoring_type='browser' AND a.target_url=$3 AND r.status='running')
            OR (a.monitoring_type='push' AND a.json_rule->>'browserTarget'=$3 AND r.check_details->>'browserStatus'='running'))
            RETURNING r.owner_id AS id`,[session,digest(token),target])
        return result.rows[0]||reply.code(403).send()
    })
}
