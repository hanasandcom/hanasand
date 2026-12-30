import { readBillingAlerts } from './billingAlerts.ts'
import { recurringSpend } from './billingSpend.ts'
import { memberUsage } from './billingControls.ts'
import { accountUsage } from './billingUsage.ts'
import type { FastifyReply, FastifyRequest } from 'fastify'
import run, { withTransaction } from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { stripeRequest } from './billingStripe.ts'

export { receiveStripeWebhook, verifyStripeSignature } from './billingStripe.ts'


export type BillingQuotaKey = 'searchesPerDay' | 'watchTerms' | 'monitoredTargets'
type BillingQuotaPeriod = 'day' | 'month' | 'lifetime'
type BillingQuota = { key: BillingQuotaKey, limit: number | null, used: number, remaining: number | null, periodStart: Date | null, resetsAt: Date | null }

const quotaPeriods: Record<BillingQuotaKey, BillingQuotaPeriod> = {
    searchesPerDay: 'day',
    watchTerms: 'lifetime',
    monitoredTargets: 'lifetime',
}

export async function getBillingQuota(userId: string, key: BillingQuotaKey): Promise<BillingQuota> {
    const storagePeriod = periodStartFor(quotaPeriods[key])
    const [entitlements, usage] = await Promise.all([
        run(`
            SELECT COALESCE(SUM((quotas ->> $2)::int), 0)::int AS quota
            FROM billing_entitlements
            WHERE user_id = $1 AND active IS TRUE AND quotas ? $2
        `, [userId, key]),
        run('SELECT used FROM billing_usage WHERE user_id = $1 AND quota_key = $2 AND period_start = $3', [userId, key, storagePeriod]),
    ])
    const limit = Number(entitlements.rows[0]?.quota || 0) || null
    const used = Number(usage.rows[0]?.used || 0)
    return { key, limit, used, remaining: limit === null ? null : Math.max(0, limit - used), periodStart: quotaPeriods[key] === 'lifetime' ? null : storagePeriod, resetsAt: resetAtFor(quotaPeriods[key]) }
}

export async function consumeBillingQuota(userId: string, key: BillingQuotaKey, amount = 1) {
    if (!Number.isInteger(amount) || amount < 1) throw new Error('Quota amount must be a positive integer.')
    const period = quotaPeriods[key]
    const periodStart = periodStartFor(period)
    return withTransaction(async query => {
        await query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`billing:${userId}:${key}:${periodStart?.toISOString() || 'lifetime'}`])
        const entitlements = await query(`
            SELECT COALESCE(SUM((quotas ->> $2)::int), 0)::int AS quota
            FROM billing_entitlements WHERE user_id = $1 AND active IS TRUE AND quotas ? $2
        `, [userId, key])
        const limit = Number(entitlements.rows[0]?.quota || 0) || null
        const current = await query('SELECT used FROM billing_usage WHERE user_id = $1 AND quota_key = $2 AND period_start = $3 FOR UPDATE', [userId, key, periodStart])
        const used = Number(current.rows[0]?.used || 0)
        const allowed = limit !== null && used + amount <= limit
        if (allowed) {
            await query(`
                INSERT INTO billing_usage (user_id, quota_key, period_start, used) VALUES ($1, $2, $3, $4)
                ON CONFLICT (user_id, quota_key, period_start) DO UPDATE SET used = EXCLUDED.used, updated_at = NOW()
            `, [userId, key, periodStart, used + amount])
        }
        return { key, limit, used: allowed ? used + amount : used, remaining: limit === null ? null : Math.max(0, limit - (allowed ? used + amount : used)), periodStart: period === 'lifetime' ? null : periodStart, resetsAt: resetAtFor(period), allowed, subscriptionRequired: limit === null }
    })
}

export async function checkBillingCapacity(userId: string, key: BillingQuotaKey, used: number) {
    const quota = await getBillingQuota(userId, key)
    return { ...quota, allowed: quota.limit !== null && used < quota.limit, subscriptionRequired: quota.limit === null }
}

export async function getBillingSubscription(req: FastifyRequest, reply: FastifyReply) {
    const auth = await tokenWrapper(req, reply)
    if (!auth.valid || !auth.id) return reply.status(401).send({ error: 'Unauthorized.' })
    const result = await run(`
        SELECT plan_id, CASE WHEN renewal_grace THEN 'past_due' ELSE status END AS status,
            current_period_start, current_period_end, cancel_at_period_end, renewal_grace
        FROM billing_subscriptions
        WHERE user_id = $1
        ORDER BY updated_at DESC, id DESC
        LIMIT 1
    `, [auth.id])
    const entitlements = await run(`
        SELECT plan_id, quotas, features
        FROM billing_entitlements
        WHERE user_id = $1 AND active IS TRUE
        ORDER BY updated_at DESC
    `, [auth.id])
    const subscription = result.rows[0]
    const quotaKeys: BillingQuotaKey[] = ['searchesPerDay', 'watchTerms', 'monitoredTargets']
    const [alerts, spend, activity, usage, quotas] = await Promise.all([readBillingAlerts(auth.id), recurringSpend(auth.id),
        memberUsage(auth.id), accountUsage(auth.id), Promise.all(quotaKeys.map(key => getBillingQuota(auth.id!, key)))])
    const watch = quotas.find(q => q.key === 'watchTerms')
    if (watch) {
        watch.used = usage.watches
        watch.remaining = watch.limit === null ? null : Math.max(0, watch.limit - watch.used)
    }
    return reply.send({
        ...alerts, checkoutLimit: spend.limit, spend, memberUsage: activity,
        packageSubscription: await packageStatus(auth.id),
        subscription: subscription ? {
            planId: subscription.plan_id,
            graceUntil: subscription.renewal_grace ? subscription.current_period_end : null,
            status: subscription.status,
            currentPeriodStart: subscription.current_period_start,
            currentPeriodEnd: subscription.current_period_end,
            cancelAtPeriodEnd: subscription.cancel_at_period_end,
        } : null,
        entitlements: entitlements.rows.map(row => ({ planId: row.plan_id, quotas: row.quotas, features: row.features })),
        hourly: usage.hourly, history: usage.history, runs: usage.runs, messages: usage.messages,
        quotas: [...usage.meters, ...quotas.filter(q => !usage.meters.some(m => m.key === q.key))],
    })
}

export async function createBillingPortal(req: FastifyRequest, reply: FastifyReply) {
    const auth = await tokenWrapper(req, reply)
    if (!auth.valid || !auth.id) return reply.status(401).send({ error: 'Unauthorized.' })
    const secret = process.env.STRIPE_SECRET_KEY
    if (!secret) return reply.status(503).send({ error: 'Billing is temporarily unavailable.' })
    const customer = await run(`SELECT stripe_customer_id FROM (
        SELECT stripe_customer_id, 1 AS priority FROM billing_subscriptions WHERE user_id=$1 AND plan_id=$2 AND status='active'
        UNION ALL SELECT stripe_customer_id, 2 FROM billing_customers WHERE user_id=$1
    ) customers ORDER BY priority LIMIT 1`, [auth.id, packagePlan()])
    const customerId = customer.rows[0]?.stripe_customer_id as string | undefined
    if (!customerId) return reply.status(409).send({ error: 'Complete a purchase before opening billing management.' })
    const body = new URLSearchParams({
        customer: customerId,
        return_url: process.env.PUBLIC_SITE_URL || 'https://hanasand.com/subscription',
    })
    const response = await stripeRequest('/v1/billing_portal/sessions', secret, body)
    if (!response.ok || typeof response.payload.url !== 'string') return reply.status(502).send({ error: 'Billing management could not be opened.' })
    return reply.send({ url: response.payload.url })
}

function periodStartFor(period: BillingQuotaPeriod) {
    if (period === 'lifetime') return new Date(0)
    const now = new Date()
    return period === 'day'
        ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
        : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}
function resetAtFor(period: BillingQuotaPeriod) {
    if (period === 'lifetime') return null
    const now = new Date()
    return period === 'day'
        ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
        : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1))
}

function packagePlan() {
    return process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_') ? 'workspace-package' : 'workspace-package-test'
}

async function colleagues(owner: string) {
    return (await run(`SELECT DISTINCT u.id, u.username FROM organization_members m
        JOIN organization_members peer USING (organization_id) JOIN users u ON u.id=peer.user_id
        WHERE m.user_id=$1 AND m.role IN ('admin','owner') AND m.status='active'
        AND peer.status='active' AND u.active AND u.id<>$1 ORDER BY u.username`, [owner])).rows
}

async function packageStatus(owner: string) {
    const result = await run(`SELECT e.quotas, e.active, COALESCE(u.used,0) AS used
        FROM billing_entitlements e JOIN billing_subscriptions s ON s.user_id=e.user_id AND s.plan_id=e.plan_id
        AND s.stripe_subscription_id=e.quotas->>'subscriptionId'
        LEFT JOIN billing_usage u ON u.user_id=e.user_id AND u.quota_key='aiTokens' AND u.period_start=s.current_period_start
        WHERE e.user_id=$1 AND e.plan_id=$2 AND s.status NOT IN ('canceled','incomplete_expired','incomplete')`, [owner, packagePlan()])
    const row = result.rows[0]
    if (!row) return null
    const { seats, members, tier, aiTokens, monthlyNok } = row.quotas
    return { seats, members, tier, aiTokens, monthlyNok, used: row.used, active: row.active,
        eligible: row.active && seats > 1 ? await colleagues(owner) : [] }
}

export async function assignPackageSeats(req: FastifyRequest, reply: FastifyReply) {
    if (req.headers['x-impersonation-token']) return reply.status(403).send()
    const auth = await tokenWrapper(req, reply)
    if (!auth.valid || !auth.id) return reply.status(401).send()
    const members = (req.body as { members?: unknown })?.members
    if (!Array.isArray(members) || members.length > 99 || new Set(members).size !== members.length) return reply.status(400).send()
    const available = new Set((await colleagues(auth.id)).map(row => row.id))
    if (members.some(id => !available.has(id))) return reply.status(400).send()
    const updated = await run(`UPDATE billing_entitlements SET quotas=jsonb_set(quotas,'{members}',$2::jsonb),updated_at=now()
        WHERE user_id=$1 AND active AND plan_id='workspace-package' AND (quotas->>'seats')::int > $3`,
    [auth.id, JSON.stringify(members), members.length])
    return updated.rowCount ? reply.send({ members }) : reply.status(409).send()
}
