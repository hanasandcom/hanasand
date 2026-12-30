import type { FastifyInstance } from 'fastify'
import hasVmPortRouteToken from '#utils/auth/vmPortRouteToken.ts'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { parseBatch } from '#utils/applicationTraffic/model.ts'
import { ingest } from '#utils/applicationTraffic/store.ts'
import { report } from '#utils/applicationTraffic/report.ts'

export function registerApplicationTraffic(app: FastifyInstance) {
    app.post('/vms/internal/application-traffic', { bodyLimit: 65536 }, async (req, res) => {
        if (!hasVmPortRouteToken(req)) return res.code(404).send()
        const events = parseBatch(req.body)
        if (!events) return res.code(400).send()
        await ingest(events)
        return res.code(204).send()
    })
    app.get('/service-console/:id/traffic', async (req, res) => {
        res.header('Cache-Control', 'private, no-store')
        if (req.headers['x-organization-id'] || req.headers['x-api-key'] || req.headers['x-impersonating-id']
            || req.headers['x-impersonation-token'] || ('apiKeyAuth' in req && req.apiKeyAuth)
            || req.headers['sec-fetch-site'] === 'cross-site') return res.code(403).send({ error: 'Use your personal account.' })
        const auth = await tokenWrapper(req, res)
        if (!auth.valid || !auth.id) {
            if (!res.sent) return res.code(401).send({ error: 'Sign in to continue.' })
            return
        }
        const { id } = req.params as { id: string }
        const { host = '', hours = '24' } = req.query as { host?: string, hours?: string }
        if (!/^[\w-]{1,128}$/.test(id) || typeof host !== 'string' || host.length > 253 || !/^[a-z0-9.-]*$/.test(host)
            || !['1','6','24'].includes(hours)) return res.code(400).send({ error: 'Invalid filter.' })
        return report(id, auth.id, host, Number(hours))
    })
}
