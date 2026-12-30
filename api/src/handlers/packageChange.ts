import { createHash } from 'node:crypto'
import { estimate, packageId, starter, type Package } from './billingPackageRates.ts'
import { unpackSubscription } from './billingPackage.ts'

export type Current = Parameters<typeof unpackSubscription>[0] & {
    schedule?: string, pending_update?: unknown, discount?: unknown, discounts?: unknown[]
    items: { data: { id: string, price: { id: string, product: string } }[] }
}
export type StripeCall = (path: string, body?: URLSearchParams, key?: string) => Promise<Record<string, unknown>>
const digest = (data: unknown) => createHash('sha256').update(JSON.stringify(data)).digest('hex')

export async function reviewChange(call: StripeCall, sub: Current, limits: Package, now: number, date = now) {
    const current = unpackSubscription(sub)
    const quote = estimate(limits)
    if (!quote || limits.compute < starter.compute || !current.paid || sub.schedule || sub.pending_update
        || sub.cancel_at_period_end || sub.discount || sub.discounts?.length || now >= current.end
        || !Number.isSafeInteger(date) || date < Math.max(current.start, now - 300) || date > now) return null
    const keys = Object.keys(starter) as (keyof Package)[]
    if (keys.every(key => limits[key] === current.quotas[key]) && quote.total === current.price) return null
    const immediate = quote.total > current.price && keys.every(key => limits[key] >= current.quotas[key])
    const item = sub.items.data[0]
    const meta = { user_id: sub.metadata.user_id, plan_id: packageId, tier: quote.name, rates: 'bundles-2',
        package_v1: JSON.stringify(Object.fromEntries(keys.map(k => [k, limits[k]]))) }
    const price = new URLSearchParams({
        currency: 'nok', unit_amount: String(quote.total * 100), 'recurring[interval]': 'month',
    })
    const base = digest([sub.id, item.price.id, current.end, meta, date])
    // Checkout inline products are archived immediately. Use the same active product for preview and payment.
    const product = 'hanasand_workspace_v1'
    price.set('product', product)
    async function getPrice(monthly: number) {
        const body = new URLSearchParams(price)
        body.set('unit_amount', String(monthly * 100))
        const result = await call('prices', body, digest(['price', product, monthly]))
        if (!result.id) throw new Error('Missing price')
        return String(result.id)
    }
    let due = 0
    const changes = new URLSearchParams({ proration_date: String(date), proration_behavior: 'always_invoice',
        'items[0][id]': item.id, 'items[0][quantity]': '1' })
    if (immediate) {
        const preview = new URLSearchParams({ subscription: sub.id, customer: sub.customer })
        for (const [key, value] of changes) {
            const [first, ...rest] = key.split('[')
            preview.set('subscription_details[' + first + ']' + (rest.length ? '[' + rest.join('[') : ''), value)
        }
        for (const [key, value] of price) {
            preview.set('subscription_details[items][0][price_data][' + key.replace('[', '][').replace(/\]$/, '') + ']', value)
        }
        const invoice = await call('invoices/create_preview', preview)
        if (invoice.currency !== 'nok' || !Number.isSafeInteger(invoice.amount_due)) throw new Error('Unexpected preview')
        due = Number(invoice.amount_due)
    }
    const review = { date, due, monthly: quote.total, immediate, renewal: current.end, confirmation: digest([base, due]) }
    async function apply() {
        const id = await getPrice(quote!.total)
        if (immediate) {
            changes.set('items[0][price]', id)
            changes.set('payment_behavior', 'error_if_incomplete')
            for (const [key, value] of Object.entries(meta)) changes.set('metadata[' + key + ']', value)
            await call('subscriptions/' + sub.id, changes, base)
            return
        }
        const priorPrice = item.price.product === product ? item.price.id : await getPrice(current.price)
        const schedule = await call('subscription_schedules', new URLSearchParams({ from_subscription: sub.id }), base)
        if (!schedule.id) throw new Error('Missing schedule')
        const path = 'subscription_schedules/' + schedule.id
        const phases = new URLSearchParams({
            end_behavior: 'release', proration_behavior: 'none',
            'phases[0][start_date]': String(current.start), 'phases[0][end_date]': String(current.end),
            'phases[0][items][0][price]': priorPrice, 'phases[0][items][0][quantity]': '1',
            'phases[1][start_date]': String(current.end), 'phases[1][items][0][price]': id,
            'phases[1][items][0][quantity]': '1', 'phases[1][proration_behavior]': 'none',
            'phases[1][duration][interval]': 'month', 'phases[1][duration][interval_count]': '1',
        })
        for (const [key, value] of Object.entries(meta)) phases.set('phases[1][metadata][' + key + ']', value)
        try { await call(path, phases, base + '-phases') }
        catch (error) {
            await call(path + '/release', new URLSearchParams(), base + '-release')
            throw error
        }
    }
    return { review, apply }
}
