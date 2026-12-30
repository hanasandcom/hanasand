import run, { withTransaction } from '#db'
import type { FastifyReply, FastifyRequest } from 'fastify'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { estimate, packageId, type Package } from './billingPackageRates.ts'

// Use identical price and hold rules for the checkout guard and background alerts.
export function spendingSql(batch: boolean) {
    const owner = batch ? 'budget.user_id' : '$1'
    const skip = batch ? '\'\'' : '$2'
    const excluded = batch ? '$1' : '$3'
    return `WITH recurring AS (
            SELECT CASE
                WHEN s.plan_id='threat-intelligence' THEN 199
                WHEN s.plan_id='monitoring' THEN 499
                ELSE (e.quotas->>'monthlyNok')::int
            END AS amount
            FROM billing_subscriptions s LEFT JOIN billing_entitlements e ON e.user_id=s.user_id
                AND e.plan_id=s.plan_id AND e.quotas->>'subscriptionId'=s.stripe_subscription_id
            WHERE s.user_id=${owner} AND s.status NOT IN ('canceled','incomplete_expired')
                AND s.plan_id<>${excluded}
            UNION ALL
            SELECT CASE WHEN feature='failover' THEN 49 END FROM container_subscriptions
            WHERE user_id=${owner} AND status NOT IN ('pending','expired','canceled','incomplete_expired','inactive')
        ), holds AS (
            SELECT amount_nok FROM billing_checkout_holds
            WHERE user_id=${owner} AND expires_at>now() AND checkout_key<>${skip}
        )
        SELECT (SELECT limit_nok FROM billing_checkout_limits WHERE user_id=${owner}) AS cap,
            coalesce(sum(amount),0)::int AS recurring, count(*)<>count(amount) AS unknown,
            (SELECT coalesce(sum(amount_nok),0)::int FROM holds) AS pending
        FROM recurring
    `
}

export function excludedPackage() {
    return process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_') ? 'workspace-package-test' : 'workspace-package'
}

export async function recurringSpend(user: string, query = run, key = '') {
    const result = await query(spendingSql(false), [user, key, excludedPackage()])
    const row = result.rows[0]
    return { limit: row.cap as number | null, recurring: Number(row.recurring), pending: Number(row.pending),
        unknown: Boolean(row.unknown) }
}

export function fitsBudget(spend: Awaited<ReturnType<typeof recurringSpend>>, amount: number) {
    return spend.limit === null || (!spend.unknown && spend.recurring + spend.pending + amount <= spend.limit)
}

export async function reserve(user: string, key: string, amount: number, expires: number) {
    return withTransaction(async query => {
        await query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['checkout:' + user])
        await query('DELETE FROM billing_checkout_holds WHERE user_id=$1 AND expires_at<=now()', [user])
        // Bound the number of temporary rows an account can create, even without a cap.
        const open = await query('SELECT count(*)::int AS total FROM billing_checkout_holds WHERE user_id=$1 AND checkout_key<>$2',
            [user,key])
        if (Number(open.rows[0]?.total) >= 100 || !fitsBudget(await recurringSpend(user,query,key),amount)) return false
        const hold = await query(`INSERT INTO billing_checkout_holds (user_id,checkout_key,amount_nok,expires_at)
            VALUES ($1,$2,$3,to_timestamp($4))
            ON CONFLICT (user_id,checkout_key) DO UPDATE SET expires_at=greatest(billing_checkout_holds.expires_at,excluded.expires_at)
            WHERE billing_checkout_holds.amount_nok=excluded.amount_nok`, [user,key,amount,expires])
        return Boolean(hold.rowCount)
    })
}

export async function reserveCheckout(req: FastifyRequest, reply: FastifyReply) {
    if (req.headers['x-impersonation-token']) return reply.status(403).send()
    const auth = await tokenWrapper(req,reply)
    if (!auth.valid || !auth.id) return reply.status(401).send()
    const { key, plan, limits, total } = (req.body || {}) as {key?: string, plan?: string, limits?: Package, total?: number}
    const price = plan===packageId && limits ? estimate(limits)?.total :
        plan==='threat-intelligence'?199:plan==='monitoring'?499:null
    if (!price || total!==price || typeof key!=='string' || !/^[a-f0-9]{64}$/.test(key)) return reply.status(400).send()
    // New web sessions expire in 35–65 minutes. Keep a grace period for webhook delivery.
    const accepted = await reserve(auth.id,key,price,Math.floor(Date.now()/1000)+4500)
    return accepted ? reply.send({ reserved: true }) : reply.status(422).send({ error: 'Check your monthly limit and pending payments.' })
}
