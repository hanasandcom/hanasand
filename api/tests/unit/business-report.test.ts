import { expect, test } from 'bun:test'
import { portfolio } from '../../src/reports/business.ts'

const account = {
    name: 'one', plan: 'Starter', revenue: 49, instances: 2, tokens: 1_000_000, subscriptions: 1, missing: 0,
}

test('counts combined subscribers once and fees per subscription', () => {
    const { total, plans } = portfolio([account, { ...account, name: 'two', subscriptions: 2 }])
    expect(total.customers).toBe(2)
    expect(plans[0].profit).toBeCloseTo(98 - 32 - 4 - 98 * 0.041 - 6 - 10)
    expect(total.profit).toBe(plans[0].profit)
})

test('captures unbilled cost and never reports a profit with missing rates', () => {
    const free = { ...account, subscriptions: 0, revenue: 0 }
    expect(portfolio([free]).total.profit).toBe(-18)
    expect(portfolio([{ ...account, missing: 1 }]).total.profit).toBeNull()
    expect(portfolio([]).total.profit).toBe(0)
})
