import type { FastifyInstance } from 'fastify'
import { tryWithDatabaseAdvisoryLock } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { ownedTarget } from '#utils/recovery/store.ts'
import { sampleApplication } from '#utils/recovery/sampleApplication.ts'

export function registerApplicationOperations(app: FastifyInstance) {
    const polling = new Set<string>()
    app.post('/service-console/:id/operations', { bodyLimit: 256 }, async (req, res) => {
        res.header('Cache-Control', 'private, no-store')
        const auth = await tokenWrapper(req, res)
        if (!auth.valid || !auth.id || req.headers['x-impersonation-token'] || req.headers['x-impersonating-id']
            || req.headers['x-api-key'] || ('apiKeyAuth' in req && req.apiKeyAuth) || req.headers['sec-fetch-site'] === 'cross-site') {
            if (!res.sent) res.code(403).send({ error: 'Use your own account.' })
            return
        }
        const { id } = req.params as { id: string }
        if (!/^[\w-]{1,128}$/.test(id)) return res.code(400).send({ error: 'Invalid deployment.' })
        const owner = auth.id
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
