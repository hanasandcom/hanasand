import { resolve4 } from 'node:dns/promises'
import type { FastifyInstance } from 'fastify'
import { randomBytes } from 'node:crypto'
import run, { withTransaction } from '#db'
import { requireVmAccess } from '#utils/vms/access.ts'
import { domainName, verifyDomain, gatewayHost } from '#utils/vms/domainProof.ts'
import { publicMonitoringRequest } from '#utils/publicMonitoringRequest.ts'

const join = 'FROM application_domains d JOIN vm_public_ports p ON p.id=d.route_id'
const fields = 'd.hostname,d.token,d.valid_until>now() AS active,d.reason,d.checked_at'
const messages = {
    missing: 'Waiting for public DNS records.', ownership: 'TXT value does not match.',
    address: 'Point the domain at the service and remove conflicting A or AAAA records.',
    retry: 'DNS lookup unavailable. Retry shortly.', invalid: 'Invalid domain.', verified: 'DNS verified.',
}

async function check(row: {hostname: string, token: string}) {
    const checkId = randomBytes(12).toString('hex')
    const claim = await run('UPDATE application_domains SET verification_id=$2 WHERE token=$1 RETURNING hostname',[row.token,checkId])
    if (!claim.rows.length) return {reason:'Mapping removed.',active:false}
    const result = await verifyDomain(row.hostname, row.token)
    const reason = messages[result]
    try {
        if (result === 'verified') await run(`UPDATE application_domains SET valid_until=NULL,checked_at=now()
            WHERE hostname=$1 AND valid_until<=now()`,[row.hostname])
        const updated = await run(`UPDATE application_domains SET checked_at=now(),reason=$2,
            valid_until=CASE WHEN $3='verified' THEN now()+interval '24 hours'
                WHEN $3='retry' THEN valid_until ELSE NULL END WHERE token=$1 AND verification_id=$4
            RETURNING hostname,valid_until>now() AS active`, [row.token,reason,result,checkId])
        if (!updated.rows.length) return {reason:'Refresh for the latest verification.', active:false}
        return { reason, active: !!updated.rows[0]?.active }
    } catch (error) {
        if ((error as {code?: string}).code !== '23505') throw error
        return {reason:'Domain already attached. Remove its previous mapping first.',active:false}
    }
}

export function startDomainChecks() {
    let pending = false
    const timer = setInterval(async () => {
        if (pending) return
        pending = true
        try {
            await run('DELETE FROM application_domains WHERE valid_until IS NULL AND coalesce(checked_at,created_at) < now()-interval \'7 days\'')
            const rows = await run(`SELECT hostname,token FROM application_domains WHERE valid_until IS NOT NULL
                AND checked_at < now()-interval '2 hours' ORDER BY checked_at LIMIT 20`)
            await Promise.allSettled(rows.rows.map(check))
        } catch { console.warn('Domain recheck unavailable') }
        finally { pending = false }
    },60000)
    return () => clearInterval(timer)
}

type Params = {id: string, routeId: string, host?: string}
export function registerApplicationDomains(app: FastifyInstance) {
    const path = '/vm/:id/public-services/:routeId/domains'
    for (const method of ['GET','POST','DELETE'] as const) {
        app.route<{Params: Params}>({
            method, url: method === 'DELETE' ? path+'/:host' : path, bodyLimit: 2048,
            async handler(req,res) {
                res.header('Cache-Control','private, no-store')
                const {id,routeId} = req.params
                const viewer = await requireVmAccess(req,res,id,false,true)
                if (!viewer) return
                if (!/^[1-9]\d{0,18}$/.test(routeId) || viewer.name.startsWith('preview-')) return res.code(400).send({error:'Choose a regular VM website.'})
                const route = await run('SELECT id FROM vm_public_ports WHERE id::text=$1 AND vm_name=$2 AND route_type=\'http\'',[routeId,viewer.name])
                if (!route.rows.length) return res.code(404).send({error:'Website unavailable.'})
                if (method === 'GET') {
                    return {addresses:await resolve4(gatewayHost).catch(()=>[]), domains:(await run(`SELECT ${fields} ${join} WHERE d.route_id=$1 ORDER BY d.created_at`,[routeId])).rows}
                }
                const input = req.body as {hostname?: string, action?: string} | undefined
                const name = domainName(method === 'DELETE' ? req.params.host : input?.hostname)
                if (!name) return res.code(400).send({error:'Enter a public domain without a scheme, port or path.'})
                if (method === 'DELETE') {
                    await run('DELETE FROM application_domains WHERE route_id=$1 AND hostname=$2',[routeId,name])
                    return {ok:true}
                }
                if (input?.action === 'add') {
                    const token = 'hanasand-verification='+randomBytes(24).toString('hex')
                    const added = await withTransaction(async query => {
                        await query('SELECT pg_advisory_xact_lock(hashtext($1))', ['vm-public-ports:'+viewer.name])
                        return query(`INSERT INTO application_domains(route_id,hostname,token)
                        SELECT $1,$2,$3 WHERE (SELECT count(*) FROM application_domains WHERE route_id=$1)<10
                        ON CONFLICT DO NOTHING RETURNING hostname`,[routeId,name,token])
                    })
                    if (!added.rows.length) return res.code(409).send({error:'Already listed or ten domains reached.'})
                    return {ok:true}
                }
                const domain = (await run(`SELECT ${fields} ${join} WHERE d.route_id=$1 AND d.hostname=$2`,[routeId,name])).rows[0]
                if (!domain) return res.code(404).send({error:'Domain unavailable.'})
                if (input?.action === 'verify') return check(domain)
                if (input?.action !== 'https' || !domain.active) return res.code(400).send({error:'Verify DNS first.'})
                try {
                    const response = await publicMonitoringRequest('https://'+name+'/', {timeoutMs:12000,followRedirects:false,readBody:false})
                    return {reason:'HTTPS answered with HTTP '+response.status+'.'}
                } catch { return {reason:'Certificate or service not ready. Retry after DNS propagation.'} }
            },
        })
    }
}
