import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import hasHanasandInternalRouteAccess, { hasHanasandInternalPageAccess } from '#utils/auth/organizationPageAccess.ts'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { loadSQL } from '#utils/loadSQL.ts'

/**
 * Fetches users and their organization memberships.
 *
 * @param req Incoming Fastify Request
 * @param res Outgoing Fastify Response
 *
 * @returns Fastify Response
 */
export default async function getUsers(req: FastifyRequest, res: FastifyReply) {
    const { valid, impersonating, id } = await tokenWrapper(req, res)
    if (res.sent) return
    if (!valid) {
        return res.status(401).send({ error: 'Unauthorized.' })
    }

    res.header('Cache-Control', 'private, no-store')
    try {
        const internalRouteAccess = await hasHanasandInternalRouteAccess(req)
        if (!internalRouteAccess.valid) {
            return res.status(403).send({ error: 'Forbidden.' })
        }

        const canViewEmail = !impersonating
        const usersQuery = await loadSQL('getUsers.sql')
        const usersResult = await run(usersQuery, [canViewEmail])
        if (!usersResult.rows.length) {
            return res.status(404).send({ error: 'There are no users.' })
        }

        const canEdit = Boolean(id && !impersonating && !('apiKeyAuth' in req && req.apiKeyAuth) && await hasHanasandInternalPageAccess(id))
        return res.send(usersResult.rows.map(user => ({ ...user, can_edit_details: canEdit })))
    } catch (error) {
        console.error(`Database error: ${JSON.stringify(error)}`)
        return res.status(500).send({ error: 'Internal Server Error' })
    }
}
