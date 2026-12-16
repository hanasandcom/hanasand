import { expect, test } from 'bun:test'
import { isReservedUsername } from '../../src/utils/auth/reservedUsernames.ts'

test('anonymous is a reserved username in the API', () => {
    expect(isReservedUsername('anonymous')).toBe(true)
    expect(isReservedUsername('Anonymous')).toBe(true)
})
