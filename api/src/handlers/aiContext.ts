import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'

export default async function getAiContext(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    const auth = await tokenWrapper(req, res)
    if (!auth.valid || !auth.id || auth.impersonating || auth.authenticatedId !== auth.id) {
        return res.status(401).send({ error: 'Unauthorized.' })
    }
    const userId = auth.id
    const result = await run(`
        SELECT u.id, u.name, COALESCE(NULLIF(u.username, ''), u.id) AS username,
               o.id AS organization_id, o.name AS organization_name, m.role
        FROM users u
        LEFT JOIN organization_members m ON m.user_id = u.id AND m.status = 'active'
        LEFT JOIN organizations o ON o.id = m.organization_id AND o.status = 'active'
        WHERE u.id = $1 AND u.active IS TRUE AND u.deletion_scheduled_at IS NULL
        ORDER BY o.name NULLS LAST, o.id NULLS LAST
    `, [userId])
    if (!result.rows.length) return res.status(404).send({ error: 'Account not found.' })
    const first = result.rows[0] as { id: string, name: string | null, username: string, organization_id: string | null, organization_name: string | null, role: string | null }
    return res.send({
        identity: { id: first.id, name: first.name, username: first.username },
        organizations: result.rows.filter((row) => row.organization_id && row.organization_name && row.role).map((row) => ({
            id: row.organization_id,
            name: row.organization_name,
            role: row.role,
        })),
    })
}
