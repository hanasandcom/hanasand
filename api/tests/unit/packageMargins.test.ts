import { expect, test } from 'bun:test'
import { marginReport } from '../../src/reports/packageMargins.ts'

const row = { account: '1', tier: 'Starter', monthly: 49, cancelling: false, instances: 3,
    tokens: 1e6, runs: 1, daysElapsed: 10, daysTotal: 30 }
const costs = { instanceMonth: 5, millionTokens: 2, paymentPercent: 2, paymentFixed: 1, otherMonthly: 4 }

test('monthly projections separate cancellation from active coverage', () => {
    const report = marginReport([row, { ...row, account: '2', cancelling: true, runs: 0 }], costs)
    expect(report.total.monthly).toBe(98)
    expect(report.total.renewing).toBe(49)
    expect(report.total.withCompletedRuns).toBe(1)
    expect(report.accounts[0].ai).toBe(6)
    expect(report.tiers[0].margin).toBeCloseTo(44.04)
})

test('missing costs and partial first days suppress margin', () => {
    expect(marginReport([row], {}).total.margin).toBeNull()
    expect(marginReport([row, { ...row, daysElapsed: 0.2 }], costs).total.margin).toBeNull()
    expect(() => marginReport([row], { ...costs, instanceMonth: -1 })).toThrow()
})
