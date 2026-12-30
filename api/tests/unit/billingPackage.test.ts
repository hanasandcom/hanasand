import { expect, test } from 'bun:test'
import { unpackSubscription } from '../../src/handlers/billingPackage.ts'
import { starter, estimate, bundles } from '../../src/handlers/billingPackageRates.ts'

test('requires recurring price and paid invoice matching package metadata', () => {
    const price = { currency: 'nok', unit_amount: 4900, recurring: { interval: 'month', interval_count: 1 } }
    const sub = {
        id: 'sub_1', customer: 'cus_1', status: 'active', created: 1, livemode: true, cancel_at_period_end: false,
        metadata: { user_id: 'user', tier: 'Starter' as const, rates: 'bundles-2', plan_id: 'workspace-package',
            package_v1: JSON.stringify(starter) },
        latest_invoice: { status: 'paid' }, items: { data: [{ quantity: 1, price, current_period_start: 1, current_period_end: 2 }] },
    }
    expect(unpackSubscription(sub).paid).toBe(true)
    expect(unpackSubscription(sub).quotas.aiTokens).toBe(5000000)
    sub.metadata.rates = 'bundles-1'
    sub.metadata.package_v1 = JSON.stringify({ ...starter, compute: 1 })
    expect(unpackSubscription(sub).quotas.compute).toBe(3)
    sub.latest_invoice.status = 'open'
    expect(unpackSubscription(sub).paid).toBe(false)
    price.unit_amount = 1
    expect(() => unpackSubscription(sub)).toThrow()
})

test('first three instances included while old invoices keep their original rates', () => {
    for (const [, price, limits] of bundles) {
        expect(limits.compute).toBeGreaterThanOrEqual(3)
        expect(estimate(limits)?.total).toBe(price)
    }
    expect(estimate({ ...starter, compute: 4 })?.total).toBe(78)
    expect(estimate({ ...starter, compute: 1 }, false, true)?.total).toBe(49)
    expect(estimate({ ...starter, compute: 2 }, false, true)?.total).toBe(78)
})

test('renewal grace never extends on retries or grants an unpaid first purchase', async () => {
    const { renewalGrace } = await import('../../src/handlers/billingPackage.ts')
    const sub = { status: 'past_due', livemode: true, latest_invoice: { status: 'open', billing_reason: 'subscription_cycle' } }
    const until = 100 + 72 * 3600
    expect(renewalGrace(sub,100,900000,true,101)).toBe(until)
    expect(renewalGrace(sub,100,900000,true,until-1)).toBe(until)
    expect(renewalGrace(sub,100,900000,true,until)).toBeNull()
    expect(renewalGrace(sub,100,900000,false,101)).toBeNull()
    expect(renewalGrace({ ...sub, status: 'canceled' },100,900000,true,101)).toBeNull()
    sub.latest_invoice.billing_reason = 'subscription_create'
    expect(renewalGrace(sub,100,900000,true,101)).toBeNull()
})
