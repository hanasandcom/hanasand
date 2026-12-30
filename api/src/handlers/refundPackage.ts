import { createHmac } from 'node:crypto'
import run, { withTransaction } from '#db'
import type { FastifyRequest, FastifyReply } from 'fastify'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { firstPayment, unusedAccountSql } from './refundPolicy.ts'

async function stripe(path: string, method = 'GET', body?: URLSearchParams, key?: string) {
    const secret = process.env.STRIPE_SECRET_KEY
    if (!secret?.startsWith('sk_live_')) throw new Error('Live billing required')
    const response = await fetch('https://api.stripe.com/v1/' + path, {
        method, body, signal: AbortSignal.timeout(6000),
        headers: { Authorization: 'Bearer ' + secret, ...(key ? { 'Idempotency-Key': key } : {}) },
    })
    if (!response.ok) throw new Error('Billing request failed')
    return response.json()
}

async function endRefundedPlan(id: string) {
    const sub = await stripe('subscriptions/' + id)
    if (sub.status !== 'canceled') {
        const ended = await stripe('subscriptions/' + id, 'DELETE')
        if (ended.status !== 'canceled') throw new Error('Cancellation pending')
    }
    await run('UPDATE billing_refund_closures SET closed_at=now() WHERE subscription_id=$1', [id])
}

export async function retryRefundClosures() {
    const pending = await run(`SELECT subscription_id FROM billing_refund_closures
        WHERE closed_at IS NULL AND created_at<now()-interval '1 minute' ORDER BY created_at LIMIT 3`)
    for (const row of pending.rows) await endRefundedPlan(row.subscription_id)
}

export async function refundPackage(req: FastifyRequest, reply: FastifyReply) {
    reply.header('Cache-Control', 'private, no-store')
    const auth = await tokenWrapper(req, reply)
    const user = auth.id
    if (!user || !auth.valid || auth.authenticatedId !== user || auth.impersonating) return reply.code(403).send({})
    const secret = process.env.STRIPE_SECRET_KEY
    if (!secret?.startsWith('sk_live_')) return { eligible: false }
    const input = req.body as { confirmation?: string }
    try {
        const result = await withTransaction(async query => {
            await query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['checkout:' + user])
            await query('SELECT pg_advisory_xact_lock(hashtext($1))', ['package:' + user])
            const account = (await query(unusedAccountSql,[user])).rows[0]
            const denied = { eligible: false }
            if (!account || !/^sub_[a-zA-Z0-9]+$/.test(account.id)) return denied
            const { id, customer } = account
            const sub = await stripe('subscriptions/' + id)
            if (sub.metadata?.user_id !== user || sub.customer !== customer || sub.status !== 'active'
                || sub.metadata.plan_id !== 'workspace-package' || sub.schedule || !sub.latest_invoice) return denied
            const invoice = await stripe('invoices/' + sub.latest_invoice + '?expand[]=payments')
            const payment = firstPayment(invoice, id, customer)
            if (!payment) return denied
            const charges = await stripe('charges?customer=' + encodeURIComponent(customer) + '&limit=100')
            const paid = charges.data.filter((charge: {paid: boolean}) => charge.paid)
            if (charges.has_more || paid.length !== 1 || paid[0].disputed || paid[0].amount_refunded !== 0
                || paid[0].payment_intent !== payment.intent || paid[0].amount_captured !== payment.amount) return denied
            const confirmation = createHmac('sha256',secret).update(JSON.stringify([user,id,payment])).digest('hex')
            if (!input?.confirmation) return { eligible: true, amount: payment.amount, confirmation }
            if (input.confirmation !== confirmation || !(await query(unusedAccountSql,[user])).rowCount) return denied
            const refunded = await stripe('refunds','POST', new URLSearchParams({
                payment_intent: payment.intent, amount: String(payment.amount), reason: 'requested_by_customer',
            }), 'unused-first-' + invoice.id)
            if (!['succeeded','pending'].includes(refunded.status) || !refunded.id) throw new Error('Refund needs review')
            await query(`INSERT INTO billing_refund_closures(subscription_id,refund_id) VALUES($1,$2)
                ON CONFLICT DO NOTHING`, [id,refunded.id])
            return { id, refunded: true }
        })
        if (!('id' in result)) return result
        try {
            await endRefundedPlan(result.id)
            return { refunded: true, closed: true }
        } catch { return { refunded: true, closed: false } }
    } catch { return reply.code(503).send({ error: 'Check Stripe or contact support to confirm the payment status.' }) }
}
