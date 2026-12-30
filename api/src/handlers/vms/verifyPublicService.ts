import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import { requireVmAccess } from '#utils/vms/access.ts'
import { publicMonitoringRequest } from '#utils/publicMonitoringRequest.ts'
import { reservedServiceHostnames } from './publicPorts.ts'

// A single anonymous HTTPS request to a saved public website. Never use a
// caller-supplied hostname, paths, request headers or redirect destinations.
export default async function verifyPublicService(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    const { id, routeId } = req.params as { id: string, routeId: string }
    const viewer = await requireVmAccess(req, res, id, false, true)
    if (!viewer) return
    if (!/^[1-9]\d{0,18}$/.test(routeId)) return res.code(400).send({ error: 'Choose a website route.' })
    const result = await run(`SELECT p.name FROM vm_public_ports p
        WHERE p.vm_name=$1 AND p.id::text=$2 AND p.route_type='http'
        AND NOT EXISTS (SELECT 1 FROM vms v WHERE LOWER(v.name)=p.name)`, [viewer.name, routeId])
    const alias = result.rows[0]?.name
    if (typeof alias !== 'string' || !/^[a-z0-9](?:[a-z0-9-]{0,39}[a-z0-9])?$/.test(alias)
        || reservedServiceHostnames.includes(alias) || /^\d+-/.test(alias)) {
        return res.code(404).send({ error: 'Website unavailable. Refresh the route list.' })
    }
    const hostname = alias + '.hanasand.com'
    try {
        const response = await publicMonitoringRequest('https://' + hostname + '/', {
            timeoutMs: 7000, followRedirects: false, readBody: false,
        })
        return res.send({ hostname, status: response.status, checkedAt: new Date().toISOString() })
    } catch {
        return res.code(502).send({ error: 'HTTPS unavailable. Check DNS, the certificate and the guest port, then retry.' })
    }
}
