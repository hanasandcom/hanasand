import type { FastifyReply, FastifyRequest } from 'fastify'
import run, { withTransaction } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'

export async function checkoutLimit(user: string): Promise<number | null> {
    const result = await run('SELECT limit_nok FROM billing_checkout_limits WHERE user_id=$1', [user])
    return result.rows[0]?.limit_nok ?? null
}

export async function setCheckoutLimit(req: FastifyRequest, reply: FastifyReply) {
    if (req.headers['x-impersonation-token']) return reply.status(403).send()
    const auth = await tokenWrapper(req, reply)
    if (!auth.valid || !auth.id) return reply.status(401).send()
    if (req.body && typeof req.body === 'object' && 'alertThreshold' in req.body) {
        const threshold = req.body.alertThreshold
        if (typeof threshold !== 'number' || ![0,50,75,80,90,95,100].includes(threshold) || 'limit' in req.body) {
            return reply.status(400).send({ error: 'Choose an alert percentage.' })
        }
        if (auth.impersonating) return reply.status(403).send()
        await run(`INSERT INTO billing_alert_preferences(user_id,threshold) VALUES ($1,$2)
            ON CONFLICT (user_id) DO UPDATE SET threshold=excluded.threshold`, [auth.id,threshold])
        return reply.send({alertThreshold:threshold})
    }
    const limit = (req.body as { limit?: unknown })?.limit
    if (limit !== null && (typeof limit !== 'number' || !Number.isSafeInteger(limit) || limit < 0 || limit > 999999)) {
        return reply.status(400).send({ error: 'Enter a whole number from 0 to 999999.' })
    }
    const user = auth.id
    await withTransaction(async query => {
        await query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['checkout:' + user])
        if (limit === null) {
            await query('DELETE FROM billing_checkout_limits WHERE user_id=$1', [user])
        } else {
            await query(`INSERT INTO billing_checkout_limits(user_id,limit_nok) VALUES ($1,$2)
                ON CONFLICT (user_id) DO UPDATE SET limit_nok=EXCLUDED.limit_nok`, [user, limit])
        }
    })
    return reply.send({ limit })
}

// Only usage on the authenticated account's own resources, never a colleague's personal activity.
export async function memberUsage(owner: string) {
    return (await run(`SELECT CASE WHEN e.actor_id=$1 THEN 'You' ELSE coalesce(u.username,'Unattributed') END AS name,
        count(*)::int AS runs,
        sum(coalesce((e.metadata->>'promptTokens')::numeric,0)+coalesce((e.metadata->>'generatedTokens')::numeric,0))::float8 AS tokens
        FROM ai_usage_events e LEFT JOIN users u ON u.id=e.actor_id
        WHERE e.owner_id=$1 AND e.kind='ai_run_completed' AND e.created_at>=now()-interval '30 days'
        GROUP BY 1 ORDER BY tokens DESC`, [owner])).rows
}
