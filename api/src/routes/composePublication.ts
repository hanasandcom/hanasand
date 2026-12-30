import type { FastifyInstance } from 'fastify'
import run, { tryWithDatabaseAdvisoryLock } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { ownedTarget } from '#utils/recovery/store.ts'
import { execute } from '#utils/compose/execute.ts'
import { safeTarget } from '#utils/compose/policy.ts'
import { postVmPublicPort } from '../handlers/vms/publicPorts.ts'

type Body = { name: string, port: number, type: string, version: string, confirm: string }

export function registerComposePublication(app: FastifyInstance) {
    app.post<{ Params: { deployment: string, id: string }, Body: Body }>(
        '/applications/:deployment/publish/:id', { bodyLimit: 1024 }, async (req, res) => {
            res.header('Cache-Control','private, no-store')
            if (req.headers['x-impersonating-id'] || req.headers['x-impersonation-token'] || req.headers['x-api-key']
                || req.headers['x-organization-id'] || ('apiKeyAuth' in req && req.apiKeyAuth)
                || req.headers['sec-fetch-site'] === 'cross-site') {
                return res.code(403).send({ error: 'Use your personal account.' })
            }
            const auth = await tokenWrapper(req,res)
            if (!auth.valid || !auth.id) {
                if (!res.sent) return res.code(401).send({ error: 'Sign in to continue.' })
                return
            }
            const owner = auth.id
            const { deployment, id } = req.params
            const body = req.body
            if (!body || Object.keys(body).some(k=>!['name','port','type','version','confirm'].includes(k))
                || typeof body.name !== 'string' || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(body.name)
                || body.type !== 'http' || !Number.isInteger(body.port) || body.port < 1024 || body.port > 65535
                || typeof body.version !== 'string' || !/^[a-f0-9]{64}$/.test(body.version)
                || body.confirm !== body.name + '.hanasand.com') {
                return res.code(400).send({error:'Review the hostname and HTTP port.'})
            }
            const first = await ownedTarget(deployment,owner)
            if (!first || first.vm !== id || !safeTarget(first)) return res.code(404).send({error:'Deployment unavailable.'})
            const lock = await tryWithDatabaseAdvisoryLock('vm-lifecycle:'+id.toLowerCase(), async ()=>{
                const target = await ownedTarget(deployment,owner)
                if (!target || target.vm !== first.vm || target.service !== first.service || target.port !== first.port
                    || !(await run(`SELECT 1 FROM vms WHERE name=$1 AND NOT COALESCE(failover_enabled,false)
                        AND vm_user_can_manage(name,$2)`,[id,owner])).rows.length) {
                    return res.code(409).send({error:'The deployment changed. Refresh the application.'})
                }
                const state = await execute(target,owner,{action:'inspect'}).catch(()=>null)
                if (!state?.ready || state.stopped || state.version !== body.version || !state.plan?.publicHttp
                    || state.plan.port !== body.port || state.outcome !== 'completed') {
                    return res.code(409).send({error:'Check the current stack and its public binding before publishing.'})
                }
                const latest = await ownedTarget(deployment,owner)
                if (!latest || latest.vm !== id || latest.service !== target.service || latest.port !== target.port) {
                    return res.code(409).send({error:'The deployment changed. Refresh the application.'})
                }
                return postVmPublicPort(req,res,{owner,service:target.service})
            })
            if (!lock.acquired) return res.code(409).send({error:'Server busy. Check the stack again shortly.'})
        })
}
