import { expect, test } from 'bun:test'
import { consoleSessionKey } from '../../src/utils/vms/consoleSessionKey'

test('parallel consoles get distinct shells in the verified user and workspace scope', () => {
    const key = (slot: unknown) => consoleSessionKey('owner', null, 'vm', slot)
    expect(key(0)).toBe(key(undefined))
    expect(key(1)).not.toBe(key(0))
    expect(key(1)).not.toBe(consoleSessionKey('other', null, 'vm', 1))
    expect(key(1)).not.toBe(consoleSessionKey('owner', 'org', 'vm', 1))
    expect(key('1')).toBe(key(0))
})
