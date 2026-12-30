import type { FastifyReply, FastifyRequest } from 'fastify'
import run, { withTransaction } from '#db'
import { hasVmAccess, requireVmAccess } from '#utils/vms/access.ts'
import config from '#constants'
import hasVmPortRouteToken from '#utils/auth/vmPortRouteToken.ts'
import { getGameServerDefinition } from '#utils/vms/gameServers.ts'

const maxPortsPerVm = 1000
const routeTypes = ['minecraft-java', 'tls', 'http', 'tcp', 'udp'] as const
const firstPublicPort = 32000
const lastPublicPort = 45000
export const reservedServiceHostnames = ['api', 'api-browsers', 'browsers', 'cashflow', 'cdn', 'cobbleverse', 'git', 'hanasand', 'idk', 'idk-api', 'identity', 'internal', 'logs', 'mail', 'name-pending', 'np', 'status', 'support', 'turn', 'www', '67']

type RouteBody = { wake?: boolean, route?: string, name?: unknown, type?: unknown, port?: unknown, game?: unknown }

export async function getVmPublicPorts(req: FastifyRequest, res: FastifyReply) {
    const { id } = req.params as { id: string }
    const viewer = await requireVmAccess(req, res, id)
    if (!viewer) return
    const result = await run(`SELECT id, name, route_type, guest_port, public_port, created_at,
            wake_on_visit AND wake_owner=(SELECT owner FROM vms WHERE name=$1) AS wake,
            (LOWER(name) = ANY($2::text[]) OR name ~ '^[0-9]+-[a-z0-9-]+$'
             OR EXISTS (SELECT 1 FROM vms WHERE LOWER(vms.name) = LOWER(vm_public_ports.name))) AS hostname_unavailable
        FROM vm_public_ports WHERE vm_name = $1 ORDER BY created_at`, [viewer.name, reservedServiceHostnames])
    const services = result.rows.map(row => ({
        wake: !!row.wake, id: String(row.id), name: row.name, type: row.route_type, port: Number(row.guest_port),
        ...(row.public_port == null ? {} : { publicPort: Number(row.public_port) }),
        hostname: row.hostname_unavailable ? null : `${row.name}.hanasand.com`, hostnameUnavailable: Boolean(row.hostname_unavailable), createdAt: row.created_at,
    }))
    const vmName = viewer.name.toLowerCase()
    return res.send({ services, canManage: viewer.admin || await hasVmAccess(viewer.name, viewer.id, true),
        hostname: `${vmName}.hanasand.com`, portAlias: `<port>-${vmName}.hanasand.com` })
}

export async function postVmPublicPort(req: FastifyRequest<{ Body: RouteBody }>, res: FastifyReply,
    stack?: { owner: string, service: string }) {
    const { id } = req.params as { id: string }
    const viewer = await requireVmAccess(req, res, id, false, true)
    if (!viewer) return
    if (typeof req.body?.wake === 'boolean') {
        if (!/^\d{1,18}$/.test(req.body.route || '')) return res.code(400).send()
        const changed = await run(`UPDATE vm_public_ports p SET wake_on_visit=$1,wake_owner=v.owner
            FROM vms v WHERE v.name=p.vm_name AND v.deleted_at IS NULL AND p.vm_name=$2 AND p.id=$3 AND p.route_type='http'`,
        [req.body.wake, viewer.name, String(req.body.route)])
        return changed.rowCount ? res.send({ ok: true }) : res.code(404).send()
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim().toLowerCase() : ''
    const type = req.body?.type
    const port = req.body?.port
    const game = typeof req.body?.game === 'string' ? getGameServerDefinition(req.body.game) : undefined
    const gameRequested = req.body?.game !== undefined
    const requestedPorts = game
        ? game.ports.map((entry, index) => ({ name: index ? `${name}-${index + 1}` : name, type: entry.protocol, port: entry.port }))
        : [{ name, type, port }]
    if (!requestedPorts.every(entry => /^[a-z0-9](?:[a-z0-9-]{0,39}[a-z0-9])?$/.test(entry.name)
        && routeTypes.includes(entry.type as typeof routeTypes[number])
        && typeof entry.port === 'number' && Number.isInteger(entry.port) && entry.port >= 1 && entry.port <= 65535)
        || (gameRequested && (!game || type !== undefined || port !== undefined))) {
        return res.code(400).send({ error: 'Use a short service name, choose a supported service type, and enter a guest port from 1 to 65535.' })
    }
    const selectedPorts = requestedPorts as Array<{ name: string, type: typeof routeTypes[number], port: number }>
    for (const entry of selectedPorts) {
        if (reservedServiceHostnames.includes(entry.name)) return res.code(409).send({ error: 'That hostname is reserved for a Hanasand service.' })
        if (/^\d+-[a-z0-9-]+$/.test(entry.name)) return res.code(409).send({ error: 'That hostname conflicts with a legacy VM port address.' })
        const hostnameCollision = await run('SELECT 1 FROM vms WHERE LOWER(name) = $1 LIMIT 1', [entry.name])
        if (hostnameCollision.rows.length) return res.code(409).send({ error: 'That hostname matches an existing VM.' })
    }
    try {
        const result = await withTransaction(async query => {
            const needsPublicPort = selectedPorts.some(entry => entry.type === 'tcp' || entry.type === 'udp')
            if (needsPublicPort) await query('SELECT pg_advisory_xact_lock(hashtext($1))', ['vm-public-ports:global'])
            // Serialize additions per VM so concurrent requests cannot exceed the cap.
            await query('SELECT pg_advisory_xact_lock(hashtext($1))', [`vm-public-ports:${viewer.name}`])
            const count = await query('SELECT COUNT(*)::int AS total FROM vm_public_ports WHERE vm_name = $1', [viewer.name])
            if (Number(count.rows[0]?.total) + selectedPorts.length > maxPortsPerVm) return { atLimit: true, rows: [] }
            let publicPort: number | null = null
            if (needsPublicPort) {
                const available = await query(`SELECT ports.start_port AS public_port
                    FROM generate_series($1::integer, $2::integer - $3::integer + 1) AS ports(start_port)
                    WHERE NOT EXISTS (SELECT 1 FROM vm_public_ports p
                        WHERE p.public_port BETWEEN ports.start_port AND ports.start_port + $3::integer - 1)
                    ORDER BY ports.start_port LIMIT 1`, [firstPublicPort, lastPublicPort, selectedPorts.length])
                if (!available.rows.length) return { noPublicPort: true, rows: [] }
                publicPort = Number(available.rows[0].public_port)
            }
            const rows = []
            for (const [index, entry] of selectedPorts.entries()) {
                const inserted = await query(`INSERT INTO vm_public_ports (vm_name, name, route_type, guest_port, public_port, created_by)
                    VALUES ($1, $2, $3, $4, $5, $6)
                    RETURNING id, name, route_type, guest_port, public_port, created_at`, [viewer.name, entry.name, entry.type, entry.port,
                    publicPort === null ? null : publicPort + index, viewer.id])
                if (stack) {
                    if (stack.owner !== viewer.id || entry.type !== 'http') throw Error('Invalid stack ownership')
                    await query('INSERT INTO application_stack_routes(route_id,owner_id,vm,service) VALUES ($1,$2,$3,$4)',
                        [inserted.rows[0].id,stack.owner,viewer.name,stack.service])
                }
                rows.push(inserted.rows[0])
            }
            return { rows }
        })
        if ('atLimit' in result && result.atLimit) return res.code(409).send({ error: `A VM can have up to ${maxPortsPerVm} public services.` })
        if ('noPublicPort' in result && result.noPublicPort) return res.code(409).send({ error: 'No public game ports are available right now.' })
        const created = result.rows.map(row => ({ id: String(row.id), name: row.name, type: row.route_type, port: Number(row.guest_port),
            ...(row.public_port == null ? {} : { publicPort: Number(row.public_port) }),
            hostname: `${row.name}.hanasand.com`, createdAt: row.created_at }))
        return res.code(201).send(game ? { services: created } : created[0])
    } catch (error) {
        if ((error as { code?: string }).code === '23505') return res.code(409).send({ error: 'That service name is already in use.' })
        req.log.error({ err: error }, 'Unable to create VM public service.')
        return res.code(500).send({ error: 'Unable to create the public service.' })
    }
}

export async function deleteVmPublicPort(req: FastifyRequest, res: FastifyReply) {
    const { id, routeId } = req.params as { id: string, routeId: string }
    const viewer = await requireVmAccess(req, res, id, false, true)
    if (!viewer) return
    const result = await run('DELETE FROM vm_public_ports WHERE id = $1 AND vm_name = $2 RETURNING id', [routeId, viewer.name])
    if (!result.rows.length) return res.code(404).send({ error: 'Public service not found.' })
    return res.send({ ok: true })
}

export async function getInternalVmPublicPorts(req: FastifyRequest, res: FastifyReply) {
    if (!hasVmPortRouteToken(req)) return res.code(404).send({ error: 'Not found.' })
    const vmResult = await run(`SELECT v.name AS vm_name, d.device_eth0_ipv4_address AS vm_ip
        FROM vms v JOIN vm_details d ON d.name = v.name
        WHERE v.deleted_at IS NULL AND v.primary_host = $1
          AND LOWER(v.name) <> ALL($2::text[])
          AND NULLIF(BTRIM(d.device_eth0_ipv4_address), '') IS NOT NULL
        ORDER BY v.name`, [config.vm_host_id, reservedServiceHostnames])
    const servicesResult = await run(`SELECT CASE WHEN p.wake_on_visit AND v.owner=p.wake_owner THEN p.id::text END AS wake_id,
        p.name, p.route_type, p.guest_port, p.public_port, v.name AS vm_name, d.device_eth0_ipv4_address AS vm_ip,
        ARRAY(SELECT a.hostname FROM application_domains a WHERE a.route_id=p.id AND a.valid_until>now()) AS domains
        FROM vm_public_ports p JOIN vms v ON v.name = p.vm_name
        JOIN vm_details d ON d.name = v.name
        WHERE v.deleted_at IS NULL AND v.primary_host = $1
          AND NULLIF(BTRIM(d.device_eth0_ipv4_address), '') IS NOT NULL
          AND LOWER(p.name) <> ALL($2::text[])
          AND p.name !~ '^[0-9]+-[a-z0-9-]+$'
          AND NOT EXISTS (SELECT 1 FROM vms named_vm WHERE LOWER(named_vm.name) = LOWER(p.name))
        ORDER BY p.created_at`, [config.vm_host_id, reservedServiceHostnames])
    const vmRoutes = vmResult.rows.map(row => {
        const vmName = String(row.vm_name).toLowerCase()
        return { hostname: `${vmName}.hanasand.com`, vmName, vmIp: row.vm_ip }
    })
    const serviceRoutes = servicesResult.rows.map(row => ({
        ...(row.wake_id ? { wakeId: row.wake_id } : {}),
        name: row.name, hostname: `${row.name}.hanasand.com`, type: row.route_type,
        vmName: row.vm_name, vmIp: row.vm_ip, port: Number(row.guest_port),
        ...(row.public_port == null ? {} : { publicPort: Number(row.public_port) }),
        ...(row.route_type === 'http' && row.domains?.length ? {domains:row.domains} : {}),
    }))
    return res.send([...vmRoutes, ...serviceRoutes])
}
