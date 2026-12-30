import type run from '#db'
import { estimate, packageId, packages, type Package } from './billingPackageRates.ts'

type Item = {
    quantity: number
    price: { currency: string, unit_amount: number, recurring: { interval: string, interval_count: number } }
    current_period_start?: number
    current_period_end?: number
}
type Subscription = {
    id: string, status: string, customer: string, livemode: boolean, created: number
    metadata: { user_id: string, plan_id: string, tier: typeof packages[number], package_v1: string, rates?: string }
    current_period_start?: number, current_period_end?: number, cancel_at_period_end: boolean
    items: { data: Item[] }, latest_invoice?: { status: string, billing_reason?: string }
}

export function unpackSubscription(sub: Subscription) {
    const metadata = sub.metadata
    const limits = JSON.parse(metadata.package_v1) as Package
    const quote = estimate(limits, !['bundles-1', 'bundles-2'].includes(metadata.rates || ''), metadata.rates !== 'bundles-2')
    const [item] = sub.items.data
    const price = item?.price
    if (!quote || metadata.plan_id !== packageId || !packages.includes(metadata.tier)
        || sub.items.data.length !== 1 || item.quantity !== 1 || price.currency !== 'nok'
        || price.unit_amount !== quote.total * 100 || price.recurring.interval !== 'month'
        || price.recurring.interval_count !== 1) throw new Error('Invalid Stripe package price or quantities')
    const start = item.current_period_start ?? sub.current_period_start
    const end = item.current_period_end ?? sub.current_period_end
    if (!start || !end || end <= start) throw new Error('Missing subscription period')
    return {
        start, end, tier: metadata.tier, limits, price: quote.total,
        paid: sub.status === 'active' && sub.latest_invoice?.status === 'paid',
        quotas: {
            ...limits, compute: Math.max(3, limits.compute),
            searchesPerDay: limits.intel, watchTerms: limits.monitoring, monitoredTargets: limits.scanner,
            aiTokens: limits.ai * 1_000_000, freeAiSeats: 1, tier: metadata.tier, monthlyNok: quote.total,
            subscriptionId: sub.id, created: sub.created,
        },
    }
}

// Read the current subscription under a per-owner lock. Webhooks may arrive out of order.
export async function syncPackage(object: Record<string, unknown>, query: typeof run) {
    const metadata = object.metadata as Subscription['metadata'] | undefined
    if (metadata?.plan_id !== packageId) return
    const id = String(object.subscription || object.id)
    const user = metadata.user_id
    const key = process.env.STRIPE_SECRET_KEY
    if (!key || !user || !/^sub_[a-zA-Z0-9]+$/.test(id)) throw new Error('Invalid package event')
    await query('SELECT pg_advisory_xact_lock(hashtext($1))', ['package:' + user])
    if (!(await query('SELECT id FROM users WHERE id = $1 FOR KEY SHARE', [user])).rowCount) return false
    const response = await fetch('https://api.stripe.com/v1/subscriptions/' + id + '?expand[]=latest_invoice', {
        headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(8000),
    })
    if (!response.ok) throw new Error('Stripe subscription lookup failed')
    const sub = await response.json() as Subscription
    if (sub.id !== id || sub.metadata.user_id !== user || sub.customer !== object.customer
        || sub.livemode !== key.startsWith('sk_live_')) throw new Error('Package account mismatch')
    const { start, end, quotas, paid, tier } = unpackSubscription(sub)
    const plan = sub.livemode ? packageId : packageId + '-test'
    await query('SELECT 1 FROM billing_subscriptions WHERE stripe_subscription_id=$1 FOR UPDATE', [id])
    const prior = await query('SELECT quotas, active FROM billing_entitlements WHERE user_id=$1 AND plan_id=$2 FOR UPDATE', [user, plan])
    const last = prior.rows[0]?.quotas
    const until = renewalGrace(sub, start, end, last?.subscriptionId === id && prior.rows[0]?.active === true)
    const active = sub.livemode && (paid || until !== null)
    // Access consumers use status and period end. Billing surfaces show the delinquency during grace.
    await query(`
        INSERT INTO billing_subscriptions (user_id, stripe_customer_id, stripe_subscription_id, plan_id, status,
            current_period_start, current_period_end, cancel_at_period_end, renewal_grace)
        VALUES ($1,$2,$3,$4,$5,to_timestamp($6),to_timestamp($7),$8,$9)
        ON CONFLICT (stripe_subscription_id) DO UPDATE SET status=EXCLUDED.status, renewal_grace=EXCLUDED.renewal_grace,
            current_period_start=EXCLUDED.current_period_start, current_period_end=EXCLUDED.current_period_end,
            cancel_at_period_end=EXCLUDED.cancel_at_period_end, updated_at=now()
    `, [user, sub.customer, id, plan, until ? 'active' : sub.status, start, until ?? end, sub.cancel_at_period_end, !!until])
    if (until) return // Preserve the last paid limits, including assigned seats.
    if (last && last.subscriptionId !== id && (!paid || last.created > sub.created)) return
    if (sub.livemode && paid) {
        await query(`INSERT INTO billing_customers (user_id, stripe_customer_id) VALUES ($1,$2)
            ON CONFLICT (user_id) DO UPDATE SET stripe_customer_id=EXCLUDED.stripe_customer_id, updated_at=now()`, [user, sub.customer])
    }
    const members = last?.subscriptionId === id ? (last.members || []).slice(0, quotas.seats - 1) : []
    await query(`
        INSERT INTO billing_entitlements (user_id,plan_id,active,quotas,features)
        VALUES ($1,$2,$3,$4::jsonb,$5::jsonb)
        ON CONFLICT (user_id,plan_id) DO UPDATE SET active=EXCLUDED.active, quotas=EXCLUDED.quotas,
            features=EXCLUDED.features, updated_at=now()
    `, [user, plan, active, JSON.stringify({ ...quotas, members }), JSON.stringify([tier, 'AI owner fallback'])])
}

export function renewalGrace(sub: Pick<Subscription, 'status' | 'latest_invoice' | 'livemode'>,
    start: number, end: number, previouslyActive: boolean, now = Date.now()/1000) {
    const deadline = Math.min(end, start + 72 * 3600)
    if (!previouslyActive || !sub.livemode || sub.status !== 'past_due' || sub.latest_invoice?.billing_reason !== 'subscription_cycle'
        || sub.latest_invoice.status !== 'open' || now < start || now >= deadline) return null
    return deadline
}
