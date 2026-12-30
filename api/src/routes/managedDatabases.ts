import type { FastifyInstance } from 'fastify'
import { databaseScope, schedule, target } from '#utils/managedDatabases/schedules.ts'
import { tryWithDatabaseAdvisoryLock } from '#db'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { parseIntent } from '#utils/managedDatabases/policy.ts'
import { execute, identity, readPassword } from '#utils/managedDatabases/runtime.ts'

export function registerManagedDatabases(app: FastifyInstance) {
    app.post('/service-console/:id/databases',{bodyLimit:1024},async(req,res)=>{
        res.header('Cache-Control','private, no-store')
        const auth=await tokenWrapper(req,res)
        if (!auth.valid || !auth.id || auth.impersonating || auth.authenticatedId!==auth.id ||
            ['x-organization-id','x-impersonation-token','x-impersonating-id','x-api-key'].some(k=>req.headers[k]) ||
            ('apiKeyAuth' in req && req.apiKeyAuth) || req.headers['sec-fetch-site']==='cross-site' ||
            req.headers['content-type']?.split(';')[0]!=='application/json') {
            if (!res.sent) return res.code(403).send({error:'Use your own personal workspace.'})
            return
        }
        const {id}=req.params as {id: string}
        if (!/^[\w-]{1,128}$/.test(id)) return res.code(400).send({error:'Select an application.'})
        const owner=auth.id
        const initial=await target(id,owner)
        if (!initial) return res.code(409).send({error:'Select a current private app on your own unshared local VM.'})
        const {vm,service}=initial
        const op=parseIntent(req.body,vm,service)
        if (!op) return res.code(400).send({error:'Review the database operation and confirmation.'})
        const lock=await tryWithDatabaseAdvisoryLock('vm-lifecycle:'+vm,async()=>{
            const uuid=await identity(vm)
            const unchanged=async()=>JSON.stringify(await target(id,owner))===JSON.stringify(initial) && await identity(vm)===uuid
            if (!await unchanged()) return
            const scope=databaseScope(owner,vm,uuid,service,op.engine)
            const audit=(phase: 'requested'|'completed'|'failed')=>recordSystemEvent(req,{
                actionType:'vm.database.'+op.action+'.'+phase, actorId:owner, targetType:'vm', targetId:vm,
                entityId:id, outcome:phase==='failed'?'failed':'success',
                context:{engine:op.engine,service,snapshot:op.snapshot || null},
            })
            if (op.action!=='status') await audit('requested')
            try {
                const status=await execute(vm,scope,op)
                if (!await unchanged()) throw Error()
                if (op.action==='schedule' && status.state!=='ready') throw Error()
                const policy=await schedule({vm,service,engine:op.engine,owner_id:owner,scope},op.action)
                let password: string|undefined
                if (op.action==='reveal') {
                    if (status.state!=='ready') throw Error()
                    password=await readPassword(vm,op)
                    if (!await unchanged()) throw Error()
                }
                if (op.action!=='status') await audit('completed')
                return {...status,policy,network:op.network,...(password?{password}:{})}
            } catch {
                if (op.action!=='status') await audit('failed')
                return
            }
        }).catch(()=>null)
        if (!lock?.acquired || !lock.result) return res.code(409).send({error:'Database operation unconfirmed. Check status before retrying.'})
        return lock.result
    })
}
