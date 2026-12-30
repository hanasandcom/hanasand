import type { FastifyInstance } from 'fastify'
import run, { tryWithDatabaseAdvisoryLock } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'
import { ownedTarget } from '#utils/recovery/store.ts'
import { execute } from '#utils/compose/execute.ts'
import { describe, follow } from '#utils/continuous/store.ts'
import { command } from '#utils/compose/policy.ts'

export function registerApplicationCompose(app: FastifyInstance) {
    app.post<{Params: {id: string}}>('/applications/:id/compose', { bodyLimit: 65536 }, async (req,res) => {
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
        const id = req.params.id
        const first = await ownedTarget(id, owner)
        if (!first) return res.code(404).send({ error: 'Requires your latest private deployment on a dedicated personal VM.' })
        const input = command(req.body, first)
        if (!input) return res.code(400).send({ error: 'Review the plan, confirmation and port. Choose a separate port above 1023.' })
        const action = input.action
        const key = 'vm-lifecycle:' + first.vm.toLowerCase()
        const locked = await tryWithDatabaseAdvisoryLock(key, async () => {
            const current = await ownedTarget(id, owner)
            if (!current || current.vm !== first.vm || current.service !== first.service || current.port !== first.port) {
                return res.code(409).send({ error: 'Deployment changed. Refresh the application.' })
            }
            const access = await run(`SELECT 1 FROM vms WHERE name=$1 AND NOT COALESCE(failover_enabled,false)
                AND vm_user_can_manage(name,$2)`, [current.vm, owner])
            if (!access.rows.length) return res.code(403).send({ error: 'Requires a VM you manage with failover off.' })
            if (input.action === 'inspect') {
                try {
                    const receipt=await execute(current,owner,input)
                    const continuous=await describe(owner,current,id,receipt).catch(()=>null)
                    return res.send({...receipt,continuous})
                }
                catch {
                    return res.code(409).send({ error: 'Requires Docker and one running Compose web image without mounts on the launch port.' })
                }
            }
            if ('plan' in input && input.plan?.publicHttp) {
                const conflict = await run('SELECT 1 FROM vm_public_ports WHERE vm_name=$1 AND guest_port=$2 LIMIT 1',
                    [current.vm, input.plan.port])
                if (conflict.rows.length) return res.code(409).send({ error: 'Remove the existing public route on this port first.' })
            }
            const audit = (phase: 'requested'|'completed'|'failed') => recordSystemEvent(req, {
                actionType: 'vm.compose.' + action + '.' + phase, actorId: owner, targetType: 'vm', targetId: current.vm,
                entityId: id, outcome: phase === 'failed' ? 'failed' : 'success',
                context: { service: current.service, replicas: 'replicas' in input ? input.replicas : null },
            })
            await audit('requested')
            if (action==='follow' || action==='unfollow') {
                try {
                    const receipt=await execute(current,owner,{action:'inspect'})
                    if (receipt.version!==input.version || !await follow(owner,current,id,receipt,action==='follow')) {
                        throw Error('Changed release')
                    }
                    await audit('completed')
                    return res.send({accepted:true})
                } catch {
                    await audit('failed')
                    return res.code(409).send({error:'Refresh the managed copy and verify the current Git release.'})
                }
            }
            res.code(202).send({ accepted: true })
            try {
                const receipt = await execute(current, owner, input)
                if (receipt.operation !== action || receipt.outcome !== 'completed') throw Error('Unverified receipt')
                await audit('completed')
            } catch {
                await audit('failed').catch(() => req.log.warn('Failed to record Compose outcome'))
            }
        })
        if (!locked.acquired) return res.code(409).send({ error: 'VM busy. Refresh shortly.' })
    })
}
