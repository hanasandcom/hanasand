import type { FastifyReply, FastifyRequest } from 'fastify'
import { withIdentityTransaction, withTransaction } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import hasHanasandInternalRouteAccess from '#utils/auth/organizationPageAccess.ts'
import { normalizeEmail } from '#utils/auth/accountIdentity.ts'

export default async function editUser(req: FastifyRequest, res: FastifyReply) {
    const session = await tokenWrapper(req, res)
    if (res.sent) return
    if (!session.valid || !session.id) return res.status(401).send({ error: 'Unauthorized.' })
    if (session.impersonating || 'apiKeyAuth' in req && req.apiKeyAuth || !(await hasHanasandInternalRouteAccess(req)).valid) {
        return res.status(403).send({ error: 'You cannot edit this account.' })
    }

    const { id } = req.params as { id: string }
    const { name, email } = (req.body ?? {}) as { name?: unknown, email?: unknown }
    const normalized = normalizeEmail(email)
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 100) {
        return res.status(400).send({ error: 'Enter a name up to 100 characters.' })
    }
    if (email !== undefined && !normalized) return res.status(400).send({ error: 'Enter a valid email address.' })

    try {
        const transaction = process.env.HANASAND_IDENTITY_DB_ENABLED === '0' ? withTransaction : withIdentityTransaction
        const result = await transaction(async query => {
            const current = await query(`
                SELECT email FROM users WHERE id = $1 AND account_type = 'user'
                AND deletion_scheduled_at IS NULL FOR UPDATE
            `, [id])
            if (!current.rowCount) return null
            const changed = normalized && normalized !== current.rows[0].email?.toLowerCase()
            if (changed) {
                await query('UPDATE password_reset_codes SET consumed_at = NOW() WHERE user_id = $1 AND consumed_at IS NULL', [id])
                await query('UPDATE users SET name = $2, email = $3, email_verified_at = NULL WHERE id = $1', [id, name.trim(), normalized])
            } else {
                await query('UPDATE users SET name = $2 WHERE id = $1', [id, name.trim()])
            }
            return { emailChanged: Boolean(changed) }
        })
        if (!result) return res.status(404).send({ error: 'User not found.' })
        req.log.info({ actorId: session.id, targetId: id, ...result }, 'Managed user updated')
        return res.send({ ok: true })
    } catch (error) {
        if ((error as { code?: string }).code === '23505') return res.status(409).send({ error: 'Email already in use.' })
        return res.status(500).send({ error: 'Unable to update user.' })
    }
}
