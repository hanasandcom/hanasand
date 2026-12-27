import { randomBytes, randomUUID } from 'crypto'
import bcrypt from 'bcrypt'
import type { FastifyReply, FastifyRequest } from 'fastify'
import run, { identityQueryOnce, withIdentityTransaction, withTransaction } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import hasHanasandInternalRouteAccess from '#utils/auth/organizationPageAccess.ts'
import { createApiKey, listApiKeys, rotateServiceAccountApiKey } from '#utils/auth/apiKeys.ts'
import { revokeAllTokens } from '#utils/auth/session.ts'
import {
    serviceAccountEndpoints,
    validateServiceAccountScopes,
    withServiceAccountAuthenticationScope,
} from '#utils/auth/serviceAccountScopes.ts'
import { recordSystemEvent } from '#utils/systemEvent.ts'

async function authorize(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'no-store')
    const auth = await tokenWrapper(req, res)
    if (!auth.valid) { res.status(401).send({ error: 'Unauthorized.' }); return null }
    if (!(await hasHanasandInternalRouteAccess(req)).valid) {
        res.status(403).send({ error: 'Hanasand Content access or higher required.' }); return null }
    return auth.id
}

export async function serviceAccountSelf(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'no-store')
    const auth = await tokenWrapper(req, res)
    if (!auth.valid) return res.status(401).send({ error: 'Unauthorized.' })
    const result = await run('SELECT id, name, created_at FROM users WHERE id = $1 AND account_type = \'service\'', [auth.id!])
    if (!result.rows.length) return res.status(403).send({ error: 'A service account key is required.' })
    const key = (req as FastifyRequest & { apiKeyAuth?: { serviceAccount?: boolean, apiKey: { scopes: ApiKeyScopeRule[] } } }).apiKeyAuth
    if (!key?.serviceAccount) return res.status(403).send({ error: 'A service account key is required.' })
    const pages = key.apiKey.scopes.some(scope => scope.enabled && scope.method === 'GET' && scope.route === '/api/db') ? ['/db'] : []
    return res.send({ ...result.rows[0], pages })
}

export async function getServiceAccounts(req: FastifyRequest, res: FastifyReply) {
    if (!await authorize(req, res)) return
    const [users, keys] = await Promise.all([
        run('SELECT id, name, service_description AS description, active, created_at, deactivated_at, deletion_scheduled_at FROM users WHERE account_type = \'service\' ORDER BY name'),
        listApiKeys(),
    ])
    const endpoints = serviceAccountEndpoints
        .filter(endpoint => endpoint.route !== '/api/service-accounts/self')
        .map(({ method, route, label }) => ({ method, route, label }))
    return res.send({ endpoints, accounts: users.rows.map(user => ({
        ...user,
        keys: keys.filter(key => key.ownerId === user.id),
    })) })
}

export async function postServiceAccount(req: FastifyRequest, res: FastifyReply) {
    const actorId = await authorize(req, res)
    if (!actorId) return
    const body = (req.body || {}) as { name?: unknown, scopes?: unknown, description?: unknown }
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100 || !validateServiceAccountScopes(body.scopes)) {
        return res.status(400).send({ error: 'Enter a name and choose supported endpoints.' })
    }
    if (body.description !== undefined && (typeof body.description !== 'string' || body.description.length > 2000)) {
        return res.status(400).send({ error: 'Description must be text up to 2,000 characters.' })
    }
    const name = body.name.trim()
    const description = typeof body.description === 'string' ? body.description.trim() : ''
    const selectedScopes = body.scopes.map((scope, index) => ({
        ...scope,
        id: `scope_${index}`,
        enabled: true,
        limits: { perSecond: 5, perMinute: 60, perHour: 1000, perDay: 10000 },
    }))
    const scopes = withServiceAccountAuthenticationScope(selectedScopes)
    const unusablePasswordHash = await bcrypt.hash(randomBytes(32).toString('base64url'), 12)
    let created: Awaited<ReturnType<typeof createApiKey>>
    try {
        // Service accounts, API keys, and their scopes are Identity-owned data.
        // Writing through the API database's read boundary (postgres_fdw views)
        // can fail even though reads still work. Keep the whole account+key write
        // in the Identity database so its foreign keys and one-time secret commit
        // atomically.
        const transaction = process.env.HANASAND_IDENTITY_DB_ENABLED === '0' ? withTransaction : withIdentityTransaction
        created = await transaction(async query => {
            const id = `svc_${randomUUID()}`
            await query(
                `INSERT INTO users (id, name, password, avatar, account_type, service_description)
                 VALUES ($1, $2, $3, '', 'service', $4)`,
                [id, name, unusablePasswordHash, description],
            )
            return createApiKey({ ownerId: id, name, tier: 'custom', scopes }, query)
        })
    } catch (error) {
        req.log.error({ err: error }, 'Service account creation transaction failed')
        return res.status(503).send({ error: 'The service account could not be created. No token was issued.' })
    }
    try {
        await recordSystemEvent(req, {
            actionType: 'service_account.created',
            actorId,
            targetType: 'service_account',
            targetId: created.apiKey.ownerId!,
            context: { scopes },
        })
    } catch (error) {
        // The account and one-time secret are already committed. Do not turn an
        // audit-store outage into a misleading failed response that invites a duplicate.
        req.log.error({ err: error, serviceAccountId: created.apiKey.ownerId },
            'Service account created but its audit event could not be recorded')
    }
    return res.status(201).send(created)
}

export async function rotateServiceAccountKey(req: FastifyRequest, res: FastifyReply) {
    const actorId = await authorize(req, res)
    if (!actorId) return
    const { id, keyId } = req.params as { id: string, keyId: string }
    let replacement: Awaited<ReturnType<typeof rotateServiceAccountApiKey>>
    try { replacement = await rotateServiceAccountApiKey(id, keyId) }
    catch (error) {
        req.log.error({ err: error, serviceAccountId: id, apiKeyId: keyId }, 'Service account key rotation failed')
        return res.status(503).send({ error: 'The token could not be replaced. The current token is still active.' })
    }
    if (!replacement) return res.status(404).send({ error: 'Active service account key not found.' })
    try {
        await recordSystemEvent(req, {
            actionType: 'service_account.key_rotated', actorId, targetType: 'service_account', targetId: id,
        })
    } catch (error) {
        req.log.error({ err: error, serviceAccountId: id, apiKeyId: keyId },
            'Service account key rotated but its audit event could not be recorded')
    }
    return res.send(replacement)
}

export async function patchServiceAccount(req: FastifyRequest, res: FastifyReply) {
    const actorId = await authorize(req, res)
    if (!actorId) return
    const { name, description } = (req.body || {}) as { name?: unknown, description?: unknown }
    if (name === undefined && description === undefined) {
        return res.status(400).send({ error: 'Provide a name or description to update.' })
    }
    if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 100)) {
        return res.status(400).send({ error: 'Enter a name up to 100 characters.' })
    }
    if (description !== undefined && (typeof description !== 'string' || description.length > 2000)) {
        return res.status(400).send({ error: 'Description must be text up to 2,000 characters.' })
    }
    const { id } = req.params as { id: string }
    const query = process.env.HANASAND_IDENTITY_DB_ENABLED === '0' ? run : identityQueryOnce
    const result = await query('UPDATE users SET name = COALESCE($2, name), service_description = COALESCE($3, service_description) WHERE id = $1 AND account_type = \'service\' AND active = TRUE RETURNING id, name, service_description AS description', [id, typeof name === 'string' ? name.trim() : null, typeof description === 'string' ? description.trim() : null])
    if (!result.rows.length) return res.status(404).send({ error: 'Service account not found.' })
    await recordSystemEvent(req, { actionType: 'service_account.updated', actorId, targetType: 'service_account', targetId: id })
    return res.send(result.rows[0])
}

export async function deleteServiceAccount(req: FastifyRequest, res: FastifyReply) {
    const actorId = await authorize(req, res)
    if (!actorId) return
    const { id } = req.params as { id: string }
    const transaction = process.env.HANASAND_IDENTITY_DB_ENABLED === '0' ? withTransaction : withIdentityTransaction
    const deleted = await transaction(async query => {
        const result = await query(`
            UPDATE users SET active = FALSE,
                deactivated_at = COALESCE(deactivated_at, NOW()), deactivated_by = $2,
                deletion_requested_at = COALESCE(deletion_requested_at, NOW()),
                deletion_scheduled_at = COALESCE(deletion_scheduled_at, NOW() + INTERVAL '30 days')
            WHERE id = $1 AND account_type = 'service' RETURNING id
        `, [id, actorId])
        if (!result.rows.length) return false
        await query('UPDATE api_keys SET enabled = FALSE, updated_at = NOW() WHERE owner_id = $1', [id])
        return true
    })
    if (!deleted) return res.status(404).send({ error: 'Service account not found.' })
    await revokeAllTokens({ userId: id, revokedBy: actorId })
    await recordSystemEvent(req, { actionType: 'service_account.revoked', actorId, targetType: 'service_account', targetId: id })
    return res.send({ message: 'Credentials revoked. Account deletion scheduled.' })
}
