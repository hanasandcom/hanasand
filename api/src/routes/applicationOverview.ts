import type { FastifyInstance } from 'fastify'
import run, {tryWithDatabaseAdvisoryLock} from '#db'
import { ownedTarget } from '#utils/recovery/store.ts'
import { readFleet } from '#utils/recovery/sampleApplication.ts'
import { scopeFor } from '#utils/telemetry/store.ts'
import { reservedServiceHostnames } from '../handlers/vms/publicPorts.ts'
import { personal } from './applicationOperations.ts'

async function overview(owner: string, id: string, stackPort: number | null = null) {
    const scope = await scopeFor(id,owner)
    if (!scope) return null
    const port = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\//.exec(scope.health)?.[1]
    const values = [owner,scope.vm,scope.service,scope.born]
    const [release,probe,incident,domains] = await Promise.all([
        run(`SELECT d.guarded_release->>'revision' AS revision, d.guarded_release->>'branch' AS branch,
                d.guarded_release->>'environment' AS environment, d.id=$4 AS latest
            FROM ai_deployments d JOIN ai_releases r ON r.deployment_id=d.id
            JOIN vm_details m ON m.name=d.vm_name AND d.guarded_release->>'vmCreated'=m.created
            WHERE d.owner_id=$1 AND d.started_by=$1 AND d.vm_name=$2 AND d.service_name=$3
                AND d.status='running' AND d.access_policy='owner_only' AND r.access_policy='owner_only'
                AND r.owner_id=$1 AND r.created_by=$1 AND r.status='current' AND r.vm_name=$2
            ORDER BY d.created_at DESC LIMIT 1`,[owner,scope.vm,scope.service,id]),
        run(`SELECT at,cpu,memory,status,latency FROM application_samples s JOIN application_telemetry t ON s.policy=t.id
            WHERE t.owner_id=$1 AND vm=$2 AND service=$3 AND born=$4 AND deployment=$5
            AND at>now()-interval '7 days' ORDER BY at DESC LIMIT 1`,[...values,id]),
        run(`SELECT status,created_at AS at FROM ai_deployments WHERE owner_id=$1 AND started_by=$1 AND vm_name=$2 AND service_name=$3
            AND created_at>=to_timestamp($4::float8) AND created_at>now()-interval '24 hours'
            AND status IN ('failed','blocked') ORDER BY created_at DESC LIMIT 3`,values),
        run(`SELECT p.name||'.hanasand.com' AS site,p.guest_port AS port, a.hostname AS domain
            FROM vm_public_ports p LEFT JOIN application_domains a ON a.route_id=p.id AND a.valid_until>now()
            WHERE p.vm_name=$1 AND p.route_type='http' AND p.created_by=$5
            AND (p.guest_port=ANY($2::int[]) OR EXISTS (SELECT 1 FROM application_stack_routes sr
                WHERE sr.route_id=p.id AND sr.owner_id=$5 AND sr.vm=$1 AND sr.service=$6))
            AND p.created_at>=to_timestamp($3::float8) AND lower(p.name)<>ALL($4::text[]) AND p.name !~ '^[0-9]+-'
            AND NOT EXISTS (SELECT 1 FROM vms v WHERE lower(v.name)=lower(p.name))
            ORDER BY p.created_at DESC LIMIT 12`,[scope.vm,[port||'0',String(stackPort||0)],
            scope.born,reservedServiceHostnames,owner,scope.service]),
    ])
    return {release:release.rows[0] ?? null, probe:probe.rows[0] ?? null, incidents:incident.rows, domains:domains.rows}
}

export function registerApplicationOverview(app: FastifyInstance) {
    app.get('/service-console/:id/overview',async(req,res)=>{
        const identity = await personal(req,res)
        if (!identity) return
        return await overview(identity.owner,identity.id) ?? res.code(404).send({error:'Refresh this application.'})
    })
    const polling = new Set<string>()
    app.post('/service-console/:id/overview',{bodyLimit:128},async(req,res)=>{
        const identity = await personal(req,res)
        if (!identity) return
        const {owner,id} = identity
        const target = await ownedTarget(id,owner)
        if (!target) return res.code(409).send({error:'Requires a private deployment on your dedicated VM.'})
        if (polling.has(owner)) return res.code(429).send({error:'Wait before checking again.'})
        polling.add(owner)
        try {
            const lock = await tryWithDatabaseAdvisoryLock('vm-lifecycle:'+target.vm.toLowerCase(),async()=>{
                const same = async()=>{
                    const t = await ownedTarget(id,owner)
                    return t && t.vm===target.vm && t.service===target.service && t.port===target.port
                }
                if (!await same()) return
                const fleet = await readFleet(target.vm,target.service,target.port,owner).catch(()=>null)
                if (!fleet || !await same()) return
                const summary = await overview(owner,id,fleet.gateway)
                return summary ? {...summary,...fleet,checkedAt:new Date().toISOString()} : null
            })
            if (lock.acquired && lock.result) return lock.result
            return res.code(409).send({error:'Server busy, unavailable or deployment changed. Refresh before retrying.'})
        } finally { setTimeout(()=>polling.delete(owner),5000).unref() }
    })
}
