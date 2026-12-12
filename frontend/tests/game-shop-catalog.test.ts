import { afterAll, expect, mock, test } from 'bun:test'
import { setEnvironmentVariable } from './helpers/env'
import { NextRequest } from 'next/server'
import { asFetch } from './helpers/fetch'

mock.module('@/utils/proxy/requireApiSession', () => ({ default: async () => ({ identity: { id: 'trusted-player', token: 'session' } }) }))
const { GET } = await import('../src/app/api/game-shop/catalog/route')
const previousFetch = globalThis.fetch
const old = { nodeEnv: process.env.NODE_ENV, enabled: process.env.GAME_WALLET_TEST_ENABLED, base: process.env.GAME_SERVER_INTERNAL_URL, secret: process.env.GAME_LINK_SECRET }
afterAll(() => {
    globalThis.fetch = previousFetch
    for (const [key, value] of Object.entries({ NODE_ENV: old.nodeEnv, GAME_WALLET_TEST_ENABLED: old.enabled, GAME_SERVER_INTERNAL_URL: old.base, GAME_LINK_SECRET: old.secret })) {
        if (value === undefined) setEnvironmentVariable(key, undefined); else setEnvironmentVariable(key, value)
    }
})

test('only configured test offers with valid prices and Gold are returned', async () => {
    process.env.GAME_WALLET_TEST_ENABLED = 'true'
    process.env.GAME_SERVER_INTERNAL_URL = 'http://game.internal'
    process.env.GAME_LINK_SECRET = 'server-secret'
    const request = new NextRequest('https://hanasand.com/api/game-shop/catalog')
    const blockedFetch = mock(async () => Response.json([]))
    globalThis.fetch = asFetch(blockedFetch)
    setEnvironmentVariable('NODE_ENV', 'production')
    expect((await GET(request)).status).toBe(503)
    expect(blockedFetch).not.toHaveBeenCalled()
    setEnvironmentVariable('NODE_ENV', 'test')
    let body: unknown = [{ key: 'pack', amount_minor: 499, currency: 'usd', coins: 100 }]
    globalThis.fetch = asFetch(mock(async (_input, init) => {
        expect(init?.headers).toEqual({ 'x-game-link-secret': 'server-secret', 'x-hanasand-user-id': 'trusted-player' })
        return Response.json(body)
    }))
    const response = await GET(request)
    expect(response.status).toBe(200)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toEqual({ products: [{ key: 'pack', amount: 499, currency: 'usd', gold: 100 }] })
    for (const invalid of [[{ key: 'pack', amount_minor: 499, currency: 'jpy', coins: 100 }], [{ key: 'pack', amount_minor: -1, currency: 'usd', coins: 100 }], [{ key: 'pack', amount_minor: 499, currency: 'usd', coins: 100 }, { key: 'pack', amount_minor: 499, currency: 'usd', coins: 100 }]]) {
        body = invalid
        expect((await GET(request)).status).toBe(503)
    }
})
