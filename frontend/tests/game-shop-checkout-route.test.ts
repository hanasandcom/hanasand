import { afterAll, expect, mock, test } from 'bun:test'
import { setEnvironmentVariable } from './helpers/env'
import { NextRequest, NextResponse } from 'next/server'
import { asFetch } from './helpers/fetch'

let signedIn = true
mock.module('@/utils/proxy/requireApiSession', () => ({ default: async () => signedIn
    ? { identity: { id: 'trusted-user', token: 'token' } }
    : { response: NextResponse.json({ error: 'Sign in' }, { status: 401 }) },
}))
const { POST } = await import('../src/app/api/game-shop/checkout/route')
const oldFetch = globalThis.fetch
const oldEnv = { ...process.env }
afterAll(() => { globalThis.fetch = asFetch(oldFetch); for (const key of ['NODE_ENV', 'GAME_WALLET_TEST_ENABLED', 'GAME_WALLET_SYNTHETIC_CHECKOUT', 'GAME_SERVER_INTERNAL_URL', 'GAME_LINK_SECRET']) { if (oldEnv[key] === undefined) setEnvironmentVariable(key, undefined); else setEnvironmentVariable(key, oldEnv[key]) } })
const retryKey = '12345678-1234-4234-8234-123456789abc'
const id = '01234567-89ab-4def-8123-456789abcdef'
function request(body: unknown, origin = 'http://localhost:3217') {
    return new NextRequest('http://localhost:3217/api/game-shop/checkout', { method: 'POST', headers: { origin, 'content-type': 'application/json', 'x-hanasand-user-id': 'attacker' }, body: JSON.stringify(body) })
}

test('synthetic checkout is local-only, session-bound and rejects browser-supplied authority', async () => {
    setEnvironmentVariable('NODE_ENV', 'test')
    process.env.GAME_WALLET_TEST_ENABLED = 'true'
    process.env.GAME_WALLET_SYNTHETIC_CHECKOUT = 'true'
    process.env.GAME_SERVER_INTERNAL_URL = 'http://127.0.0.1:9999'
    process.env.GAME_LINK_SECRET = 'secret'
    let calls = 0
    globalThis.fetch = asFetch(mock(async (input, init) => {
        calls++
        expect(init?.headers).toEqual({ 'content-type': 'application/json', 'x-game-link-secret': 'secret', 'x-hanasand-user-id': 'trusted-user' })
        if (String(input).endsWith('/wallet/orders')) return Response.json({ id, status: 'created' })
        return Response.json({ id, checkout_url: 'https://checkout.stripe.com/c/pay/cs_test_fixture' })
    }))
    const body = { productKey: 'pack', retryKey }
    signedIn = false
    expect((await POST(request(body))).status).toBe(401)
    signedIn = true
    expect((await POST(request({ ...body, identity: 'attacker' }))).status).toBe(503)
    expect((await POST(request(body, 'https://evil.test'))).status).toBe(503)
    setEnvironmentVariable('NODE_ENV', 'production')
    expect((await POST(request(body))).status).toBe(503)
    setEnvironmentVariable('NODE_ENV', 'test')
    process.env.GAME_SERVER_INTERNAL_URL = 'https://game.example'
    expect((await POST(request(body))).status).toBe(503)
    process.env.GAME_SERVER_INTERNAL_URL = 'http://127.0.0.1:9999'
    const result = await POST(request(body))
    expect(result.status).toBe(200)
    expect(result.headers.get('cache-control')).toBe('no-store')
    expect(await result.json()).toEqual({ id, checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_test_fixture' })
    expect(calls).toBe(2)
})
