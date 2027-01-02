import { expect, test } from 'bun:test'
import { accountCost } from '../src/app/dashboard/applications/costModel'

const spend = {recurring: 1499, pending: 50, unknown: false}
const quotas = [{key: 'compute', limit: 3, used: 2, remaining: 1}]

test('existing VM uses current quota and shows recurring account charges without pending purchases', () => {
    expect(accountCost({spend, quotas}, false)).toEqual({
        recurring: '1,499 kr/month in recurring account charges',
        capacity: '2 of 3 VM slots used'
    })
})

test('a new preview needs one VM, even if no slots remain', () => {
    expect(accountCost({quotas}, true).capacity).toContain('0 left after this preview')
    for (const used of [3, 4]) {
        const full = [{...quotas[0], used, remaining: 0}]
        expect(accountCost({quotas: full}, true).capacity).toContain('Free a slot')
        expect(accountCost({quotas: full}, false).capacity).not.toContain('Free a slot')
    }
})

test('missing and partial billing data cannot imply free hosting or unlimited capacity', () => {
    expect(accountCost(null, true)).toEqual({recurring: 'Account total unavailable', capacity: 'VM allowance unavailable'})
    expect(accountCost({spend: {...spend, unknown: true}, quotas}, false).recurring).toContain('unavailable')
    expect(accountCost({quotas: [{...quotas[0], limit: null}]}, true).capacity).toContain('unavailable')
    expect(accountCost({spend: {...spend, recurring: 0}}, false).recurring).toStartWith('0 kr/month')
})
