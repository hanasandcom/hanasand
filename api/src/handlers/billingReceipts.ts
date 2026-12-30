import type { FastifyReply, FastifyRequest } from 'fastify'
import run from '#db'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'

export const receiptsSql = `
    WITH events AS (
        SELECT payload->'data'->'object' AS invoice, to_timestamp((payload->>'created')::bigint) AS received
        FROM stripe_webhook_events WHERE event_type='invoice.paid' AND payload->>'livemode'=$2
    ), paid AS (
        SELECT DISTINCT ON (invoice->>'id')
            invoice->>'number' AS number, invoice->>'hosted_invoice_url' AS url,
            (invoice->>'amount_paid')::bigint AS amount,
            coalesce(to_timestamp((invoice#>>'{status_transitions,paid_at}')::bigint),received) AS paid_at
        FROM events JOIN billing_subscriptions s ON s.stripe_subscription_id=coalesce(
            invoice#>>'{parent,subscription_details,subscription}', invoice->>'subscription')
        WHERE s.user_id=$1 AND s.stripe_customer_id=invoice->>'customer' AND invoice->>'currency'='nok'
            AND invoice->>'id' IS NOT NULL AND (invoice->>'amount_paid')::bigint>0
        ORDER BY invoice->>'id',received DESC
    )
    SELECT * FROM paid ORDER BY paid_at DESC LIMIT 12
`

export async function billingReceipts(req: FastifyRequest, reply: FastifyReply) {
    const auth = await tokenWrapper(req, reply)
    if (!auth.valid || !auth.id || auth.authenticatedId !== auth.id || auth.impersonating) return reply.code(403).send({})
    const live = process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')
    const result = await run(receiptsSql, [auth.id, String(!!live)])
    reply.header('Cache-Control', 'private, no-store')
    return result.rows.map(row => ({
        number: row.number, paidAt: row.paid_at, amount: Number(row.amount),
        url: /^https:\/\/invoice\.stripe\.com\//.test(row.url) ? row.url : null,
    }))
}
