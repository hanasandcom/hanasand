import { afterEach, describe, expect, test } from 'bun:test'
import { setSharedCookieWithExpiresAt } from './cookies'

const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
const originalWindow = Object.getOwnPropertyDescriptor(globalThis, 'window')

afterEach(() => {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
    else Reflect.deleteProperty(globalThis, 'document')
    if (originalWindow) Object.defineProperty(globalThis, 'window', originalWindow)
    else Reflect.deleteProperty(globalThis, 'window')
})

describe('shared authentication cookies', () => {
    test('writes rotated auth cookies to the shared Hanasand domain', () => {
        const writes: string[] = []
        Object.defineProperty(globalThis, 'document', {
            configurable: true,
            value: { set cookie(value: string) { writes.push(value) } },
        })
        Object.defineProperty(globalThis, 'window', {
            configurable: true,
            value: { location: { hostname: 'app.hanasand.com' } },
        })

        setSharedCookieWithExpiresAt('access_token', 'rotated', '2026-10-22T00:00:00.000Z')

        expect(writes).toHaveLength(2)
        expect(writes[0]).toContain('Max-Age=0')
        expect(writes[1]).toContain('access_token=rotated; expires=Thu, 22 Oct 2026 00:00:00 GMT')
        expect(writes[0]).not.toContain('domain=.hanasand.com')
        expect(writes[1]).toContain('domain=.hanasand.com; Secure')
    })
})
