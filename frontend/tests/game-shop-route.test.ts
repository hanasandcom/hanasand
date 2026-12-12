import { afterAll, expect, mock, test } from 'bun:test'
import { setEnvironmentVariable } from './helpers/env'
import { NextRequest, NextResponse } from 'next/server'
import { asFetch } from './helpers/fetch'

let signedIn = false
mock.module('@/utils/proxy/requireApiSession', () => ({
    default: async () => signedIn
        ? { identity: { id: 'trusted-player', token: 'session', canEditInternalPages: false } }
        : { response: NextResponse.json({ error: 'Sign in' }, { status: 401, headers: { 'cache-control': 'no-store' } }) },
}))
const { GET } = await import('../src/app/api/game-shop/route')
const originalFetch = globalThis.fetch
const originalEnv = { nodeEnv: process.env.NODE_ENV, enabled: process.env.GAME_WALLET_TEST_ENABLED, base: process.env.GAME_SERVER_INTERNAL_URL, secret: process.env.GAME_LINK_SECRET }
afterAll(() => {
    globalThis.fetch = originalFetch
    for (const [key, value] of Object.entries({ NODE_ENV: originalEnv.nodeEnv, GAME_WALLET_TEST_ENABLED: originalEnv.enabled, GAME_SERVER_INTERNAL_URL: originalEnv.base, GAME_LINK_SECRET: originalEnv.secret })) {
        if (value === undefined) setEnvironmentVariable(key, undefined); else setEnvironmentVariable(key, value)
    }
})

test('authenticated proxy derives identity and rejects invalid or unavailable balances', async () => {
    const request = new NextRequest('https://hanasand.com/api/game-shop', { headers: { 'x-hanasand-user-id': 'attacker', 'x-game-link-secret': 'attacker' } })
    signedIn = false
    expect((await GET(request)).status).toBe(401)
    signedIn = true
    process.env.GAME_WALLET_TEST_ENABLED = 'false'
    expect((await GET(request)).status).toBe(503)
    process.env.GAME_WALLET_TEST_ENABLED = 'true'
    process.env.GAME_SERVER_INTERNAL_URL = 'http://game.internal'
    process.env.GAME_LINK_SECRET = 'server-secret'
    const blockedFetch = mock(async () => Response.json({ status: 'linked', coins: 99 }))
    globalThis.fetch = asFetch(blockedFetch)
    setEnvironmentVariable('NODE_ENV', 'production')
    expect((await GET(request)).status).toBe(503)
    expect(blockedFetch).not.toHaveBeenCalled()
    setEnvironmentVariable('NODE_ENV', 'test')
    let body: unknown = { status: 'linked', coins: 42 }
    globalThis.fetch = asFetch(mock(async (input, init) => {
        expect(String(input)).toBe('http://game.internal/wallet/account')
        expect(init?.headers).toEqual({ 'x-game-link-secret': 'server-secret', 'x-hanasand-user-id': 'trusted-player' })
        expect(init?.cache).toBe('no-store')
        return Response.json(body)
    }))
    const linked = await GET(request)
    expect(linked.status).toBe(200)
    expect(linked.headers.get('cache-control')).toBe('no-store')
    expect(await linked.json()).toEqual({ state: 'linked', gold: 42 })
    for (const status of ['unlinked', 'migration_pending', 'review']) {
        body = { status, coins: null }
        expect(await (await GET(request)).json()).toEqual({ state: status })
    }
    for (const invalid of [{ status: 'linked', coins: null }, { status: 'linked', coins: -1 }, { status: 'unlinked', coins: 5 }, { status: 'unknown', coins: 0 }]) {
        body = invalid
        expect((await GET(request)).status).toBe(503)
    }
    globalThis.fetch = asFetch(mock(async () => { throw new Error('offline') }))
    expect((await GET(request)).status).toBe(503)
})
