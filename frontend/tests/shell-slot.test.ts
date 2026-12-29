import { test, expect } from 'bun:test'
import { claimShellSlot } from '../src/utils/vms/shellSlot'

test('concurrent tabs reserve distinct shells and a released shell can reconnect', async () => {
    const held = new Set<string>()
    const locks = {
        async request(key: string, _options: unknown, use: (lock: object | null) => Promise<void>) {
            if (held.has(key)) return use(null)
            held.add(key)
            try { await use({}) } finally { held.delete(key) }
        },
    } as unknown as LockManager
    const first = new AbortController()
    const second = new AbortController()
    expect(await claimShellSlot('vm', first.signal, locks)).toBe(0)
    expect(await claimShellSlot('vm', second.signal, locks)).toBe(1)
    expect(await claimShellSlot('other', second.signal, locks)).toBe(0)
    first.abort()
    await Promise.resolve()
    expect(await claimShellSlot('vm', second.signal, locks)).toBe(0)
    second.abort()
    await Promise.resolve()
    expect(held.size).toBe(0)
})
