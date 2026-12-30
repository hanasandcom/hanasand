import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify'
import { tryWithDatabaseAdvisoryLock } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { ownedTarget } from '#utils/recovery/store.ts'
import { sampleApplication } from '#utils/recovery/sampleApplication.ts'
import { configure, history } from '#utils/telemetry/store.ts'

export async function personal(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    const auth = await tokenWrapper(req, res)
    if (!auth.valid || !auth.id || req.headers['x-impersonation-token'] || req.headers['x-impersonating-id']
        || req.headers['x-organization-id'] || req.headers['x-api-key'] || ('apiKeyAuth' in req && req.apiKeyAuth) || req.headers['sec-fetch-site'] === 'cross-site') {
        if (!res.sent) res.code(403).send({ error: 'Use your own account.' })
        return
    }
    const { id } = req.params as { id: string }
    if (!/^[\w-]{1,128}$/.test(id)) {
        res.code(400).send({ error: 'Invalid deployment.' })
        return
    }
    return { owner: auth.id, id }
}

export function registerApplicationOperations(app: FastifyInstance) {
    app.get('/service-console/:id/telemetry', async (req, res) => {
        const identity = await personal(req, res)
        if (!identity) return
        const result = await history(identity.id, identity.owner)
        return result ?? res.code(404).send({ error: 'Refresh to select the latest deployment.' })
    })
    app.post('/service-console/:id/telemetry', { bodyLimit: 256 }, async (req, res) => {
        const identity = await personal(req, res)
        if (!identity) return
        const { action, revision } = (req.body ?? {}) as Record<string, unknown>
        if (typeof action !== 'string' || !['enable', 'disable', 'erase'].includes(action)
            || typeof revision !== 'string' || revision.length > 64) return res.code(400).send({ error: 'Invalid policy.' })
        if (!await configure(identity.id, identity.owner, action, revision)) {
            return res.code(409).send({ error: 'Refresh and check eligibility. Five active applications per owner.' })
        }
        return { ok: true }
    })
    const polling = new Set<string>()
    app.post('/service-console/:id/operations', { bodyLimit: 256 }, async (req, res) => {
        const identity = await personal(req, res)
        if (!identity) return
        const { owner, id } = identity
        const initial = await ownedTarget(id, owner)
        if (!initial) return res.code(409).send({ error: 'Select your latest running private deployment with a local health port.' })
        if (polling.has(owner)) return res.code(429).send({ error: 'Wait a few seconds before sampling again.' })
        polling.add(owner)
        try {
            const lock = await tryWithDatabaseAdvisoryLock('vm-lifecycle:' + initial.vm.toLowerCase(), async () => {
                const unchanged = async () => {
                    const target = await ownedTarget(id, owner)
                    return target?.vm === initial.vm && target.service === initial.service && target.port === initial.port
                }
                if (!await unchanged()) return null
                const stats = await sampleApplication(initial.vm, initial.service, initial.port).catch(() => null)
                return stats && await unchanged() ? stats : null
            })
            if (!lock.acquired) return res.code(409).send({ error: 'Another VM operation is running. Retry shortly.' })
            if (!lock.result) return res.code(409).send({ error: 'Could not sample a single running Compose container on the launch port.' })
            return lock.result
        } finally {
            setTimeout(() => polling.delete(owner), 5000).unref()
        }
    })
}
