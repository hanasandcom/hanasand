import { expect, test } from 'bun:test'
import { reviewChange, type Current, type StripeCall } from '../../src/handlers/packageChange.ts'
import { starter, bundles } from '../../src/handlers/billingPackageRates.ts'

function subscription(index = 0): Current {
    const [tier, price, limits] = bundles[index]
    return {
        id: 'sub_example', customer: 'customer', livemode: false, status: 'active', created: 10, cancel_at_period_end: false,
        current_period_start: 10, current_period_end: 500, latest_invoice: { status: 'paid' },
        metadata: { user_id: 'owner', plan_id: 'workspace-package', tier, package_v1: JSON.stringify(limits), rates: 'bundles-2' },
        items: { data: [{ id: 'item', quantity: 1, price: { id: 'old', product: 'hanasand_workspace_v1', currency: 'nok',
            unit_amount: price * 100, recurring: { interval: 'month', interval_count: 1 } } }] },
    }
}

function mock() {
    const calls = new Map<string,URLSearchParams>()
    const call: StripeCall = async (path, body) => {
        calls.set(path, body!)
        return { id: 'example', currency: 'nok', amount_due: 2400 }
    }
    return { calls, call }
}
test('upgrade previews only and reuses the proration instant', async () => {
    const { calls, call } = mock()
    const offer = await reviewChange(call, subscription(), bundles[1][2], 120, 100)
    expect(offer?.review.due).toBe(2400)
    expect(calls.size).toBe(1)
    const preview = calls.get('invoices/create_preview')!
    expect(preview.get('subscription_details[items][0][price_data][recurring][interval]')).toBe('month')
    expect(preview.get('subscription_details[items][0][price_data][product]')).toBe('hanasand_workspace_v1')
    expect(preview.get('subscription_details[items][0][price_data][unit_amount]')).toBe('9900')
    await offer!.apply()
    const update = calls.get('subscriptions/sub_example')!
    expect(update.get('proration_date')).toBe(preview.get('subscription_details[proration_date]'))
    expect(update.get('payment_behavior')).toBe('error_if_incomplete')
    expect(update.get('metadata[tier]')).toBe('Developers')
})
test('downgrade preserves the paid period and changes quantities only at renewal', async () => {
    const { calls, call } = mock()
    const offer = await reviewChange(call, subscription(1), starter, 120)
    expect(offer?.review.immediate).toBe(false)
    expect(calls.size).toBe(0)
    await offer!.apply()
    const schedule = calls.get('subscription_schedules/example')!
    expect(schedule.get('phases[0][items][0][price]')).toBe('old')
    expect(schedule.get('phases[1][start_date]')).toBe('500')
    expect(schedule.get('phases[1][metadata][tier]')).toBe('Starter')
})
test('unchanged, expired, scheduled and unpaid requests never mutate Stripe', async () => {
    const { calls, call } = mock()
    expect(await reviewChange(call, subscription(), starter, 120)).toBeNull()
    expect(await reviewChange(call, subscription(1), starter, 450, 120)).toBeNull()
    expect(await reviewChange(call, { ...subscription(1), schedule: 'pending' }, starter, 120)).toBeNull()
    expect(await reviewChange(call, { ...subscription(1), status: 'past_due' }, starter, 120)).toBeNull()
    expect(calls.size).toBe(0)
})
