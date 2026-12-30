import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { queryOnce } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { vmLifecycleLock } from '#utils/vms/lifecycleLock.ts'
import { inspect } from '#utils/recovery/inspect.ts'
import { ownedTarget, policyState } from '#utils/recovery/store.ts'

async function session(req: FastifyRequest, res: FastifyReply) {
    const auth = await tokenWrapper(req, res)
    if (!auth.valid || !auth.id || req.headers['x-impersonation-token'] || req.headers['x-impersonating-id']
        || req.headers['x-api-key'] || ('apiKeyAuth' in req && req.apiKeyAuth)) {
        if (!res.sent) res.code(403).send({ error: 'Sign in with your personal account.' })
        return
    }
    res.header('Cache-Control', 'private, no-store')
    return auth.id
}

export function registerServiceRecovery(app: FastifyInstance) {
    const path = '/service-recovery/:id'
    app.get(path, async (req, res) => {
        const owner = await session(req, res)
        if (!owner) return
        const { id } = req.params as { id: string }
        return { policy: await policyState(id, owner) }
    })
    app.post(path, async (req, res) => {
        const owner = await session(req, res)
        if (!owner) return
        const { id } = req.params as { id: string }
        const body = req.body as { action?: string, container?: string, uuid?: string, confirm?: string } | undefined
        if (body?.action === 'disable') {
            // Allow disabling after access changes. Use the stored VM to serialize with a reserved restart.
            const result = await queryOnce('SELECT vm FROM service_recovery WHERE deployment=$1 AND owner_id=$2', [id, owner])
            const vm = result.rows[0]?.vm
            if (!vm) return { policy: null }
            return vmLifecycleLock(vm, async () => {
                await queryOnce(`UPDATE service_recovery SET enabled=false, revision=$3, outcome='Disabled by owner'
                    WHERE deployment=$1 AND owner_id=$2 AND vm=$4`, [id, owner, randomUUID(), vm])
                return { policy: await policyState(id, owner) }
            })
        }
        if (body?.action !== 'inspect' && body?.action !== 'enable') return res.code(400).send({ error: 'Choose a recovery action.' })
        const target = await ownedTarget(id, owner)
        if (!target) return res.code(409).send({ error: 'Requires your latest running private deployment on a personal VM.' })
        try {
            return await vmLifecycleLock(target.vm, async () => {
                const current = await ownedTarget(id, owner)
                if (current?.vm !== target.vm || current.service !== target.service || current.port !== target.port) {
                    return res.code(409).send({ error: 'The deployment changed. Refresh before continuing.' })
                }
                const { uuid, sample } = await inspect(target.vm, target.service, target.port)
                if (sample.state !== 'healthy') return res.code(409).send({ error: 'Start from a healthy service.' })
                if (body.action === 'inspect') return { container: sample.id, uuid, service: target.service, vm: target.vm }
                if (body.container !== sample.id || body.uuid !== uuid || body.confirm !== target.service + '@' + target.vm) {
                    return res.code(409).send({ error: 'Target confirmation changed. Inspect again.' })
                }
                const result = await queryOnce(`INSERT INTO service_recovery
                    (deployment,owner_id,vm,uuid,container,enabled,expires,outcome,revision)
                    VALUES ($1,$2,$3,$4,$5,true,now()+interval '7 days','Monitoring',$6)
                    ON CONFLICT(deployment) DO UPDATE SET enabled=true, revision=$6, expires=excluded.expires,
                    uuid=$4, container=$5, outcome='Monitoring', failures=0, next_check=now(),
                    restarts=CASE WHEN service_recovery.expires<=now() THEN 0 ELSE service_recovery.restarts END
                    WHERE service_recovery.owner_id=$2 AND (NOT service_recovery.enabled OR service_recovery.expires<=now())
                    AND (service_recovery.restarts<3 OR service_recovery.expires<=now()) RETURNING deployment`,
                [id, owner, target.vm, uuid, sample.id, randomUUID()])
                if (!result.rows.length) return res.code(409).send({ error: 'Already active or restart budget exhausted.' })
                return { policy: await policyState(id, owner) }
            })
        } catch {
            return res.code(409).send({ error: 'Could not verify the Compose service. Check its published port and Docker health check.' })
        }
    })
}
