import { expect, test } from 'bun:test'
import { parseGameAccount } from '../src/app/game/shop/account'

test('only complete, non-negative integer balances are displayed', () => {
    expect(parseGameAccount({ state: 'linked', gold: 25, gems: 3 })).toEqual({ state: 'linked', gold: 25, gems: 3 })
    for (const value of [undefined, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, '42']) {
        expect(parseGameAccount({ state: 'linked', gold: value, gems: 0 })).toBeNull()
        expect(parseGameAccount({ state: 'linked', gold: 0, gems: value })).toBeNull()
    }
    expect(parseGameAccount({ state: 'unlinked' })).toEqual({ state: 'unlinked' })
    expect(parseGameAccount({ state: 'migration_pending' })).toEqual({ state: 'migration_pending' })
    expect(parseGameAccount({ state: 'unknown', gold: 0, gems: 0 })).toBeNull()
})
