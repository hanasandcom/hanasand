import { withTransaction } from '#db'
import type { FastifyReply, FastifyRequest } from 'fastify'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { reviewChange, type Current, type StripeCall } from './packageChange.ts'
import { fitsBudget, recurringSpend } from './billingSpend.ts'
import { packageId, type Package } from './billingPackageRates.ts'

export async function changePackage(req: FastifyRequest, reply: FastifyReply) {
    const auth = await tokenWrapper(req, reply)
    const user = auth.id
    if (!auth.valid || !user || auth.authenticatedId !== user || auth.impersonating) return reply.code(403).send({})
    const secret = process.env.STRIPE_SECRET_KEY
    if (!secret) return reply.code(503).send({})
    const live = secret.startsWith('sk_live_')
    const input = req.body as { limits: Package, date?: number, confirmation?: string }
    if (!input?.limits) return reply.code(400).send({})
    const call: StripeCall = async (path, body, key) => {
        const response = await fetch('https://api.stripe.com/v1/' + path, {
            method: body ? 'POST' : 'GET', body, signal: AbortSignal.timeout(8000),
            headers: { Authorization: 'Bearer ' + secret, ...(key ? { 'Idempotency-Key': key } : {}) },
        })
        if (!response.ok) throw new Error('Stripe change failed')
        return response.json() as Promise<Record<string, unknown>>
    }
    try {
        const result = await withTransaction(async query => {
            await query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['checkout:' + user])
            await query('SELECT pg_advisory_xact_lock(hashtext($1))', ['package:' + user])
            const { rows } = await query(`SELECT s.stripe_subscription_id AS id,s.stripe_customer_id AS customer,e.quotas
                FROM billing_subscriptions s JOIN billing_entitlements e ON e.user_id=s.user_id AND e.plan_id=s.plan_id
                WHERE s.user_id=$1 AND s.plan_id=$2 AND s.status='active' AND s.current_period_end>now()
                AND e.quotas->>'subscriptionId'=s.stripe_subscription_id FOR UPDATE`, [user, live ? packageId : packageId + '-test'])
            const row = rows[0]
            if (!row || !/^sub_[a-zA-Z0-9]+$/.test(row.id)) return { error: 'No active package found.' }
            const raw = await call('subscriptions/' + row.id + '?expand[]=latest_invoice')
            const sub = raw as unknown as Current
            if (sub.id !== row.id || sub.metadata.user_id !== user || sub.customer !== row.customer || sub.livemode !== live)
                throw new Error('Subscription mismatch')
            if (sub.schedule) return { error: 'A change is already scheduled. Contact support to adjust it.' }
            if (row.quotas.members?.length >= input.limits.seats) return { error: 'Remove extra seats before switching.' }
            const offer = await reviewChange(call, sub, input.limits, Math.floor(Date.now()/1000), input.date)
            if (!offer) return { error: 'No change available. Check your current plan and payment status.' }
            if (!offer.review.immediate && offer.review.monthly > row.quotas.monthlyNok)
                return { error: 'Keep existing limits when upgrading. Reduce individual limits in a separate change.' }
            const spend = await recurringSpend(user, query)
            if (!fitsBudget(spend, offer.review.monthly - row.quotas.monthlyNok)) return { error: 'Check your monthly spending limit.' }
            if (!input.confirmation) return offer.review
            if (input.confirmation !== offer.review.confirmation) return { error: 'The price changed. Review again.' }
            await offer.apply()
            return { applied: true }
        })
        return reply.code('error' in result ? 409 : 200).send(result)
    } catch {
        return reply.code(502).send({ error: 'Could not confirm this change. Check your plan and payment method before retrying.' })
    }
}
