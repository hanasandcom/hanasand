import { afterAll, expect, mock, test } from 'bun:test'
import { setEnvironmentVariable } from './helpers/env'
import { NextRequest } from 'next/server'
import { asFetch } from './helpers/fetch'

mock.module('@/utils/proxy/requireApiSession', () => ({ default: async () => ({ identity: { id: 'trusted-user', token: 'token' } }) }))
const { GET } = await import('../src/app/api/game-shop/orders/[id]/route')
const originalFetch = globalThis.fetch
const originalEnv = { ...process.env }
afterAll(() => { globalThis.fetch = originalFetch; for (const key of ['NODE_ENV', 'GAME_WALLET_TEST_ENABLED', 'GAME_WALLET_SYNTHETIC_CHECKOUT', 'GAME_SERVER_INTERNAL_URL', 'GAME_LINK_SECRET']) { if (originalEnv[key] === undefined) setEnvironmentVariable(key, undefined); else setEnvironmentVariable(key, originalEnv[key]) } })
const id = '01234567-89ab-4def-8123-456789abcdef'

test('order status comes from the identity-bound server and rejects unknown states', async () => {
    setEnvironmentVariable('NODE_ENV', 'test')
    process.env.GAME_WALLET_TEST_ENABLED = 'true'
    process.env.GAME_WALLET_SYNTHETIC_CHECKOUT = 'true'
    process.env.GAME_SERVER_INTERNAL_URL = 'http://127.0.0.1:9999'
    process.env.GAME_LINK_SECRET = 'secret'
    const request = new NextRequest('http://localhost:3217/api/game-shop/orders/' + id, { headers: { 'x-hanasand-user-id': 'attacker' } })
    let body: unknown = { id, status: 'created' }
    globalThis.fetch = asFetch(mock(async (input, init) => {
        expect(String(input)).toBe(`http://127.0.0.1:9999/wallet/orders/${id}`)
        expect(init?.headers).toEqual({ 'x-game-link-secret': 'secret', 'x-hanasand-user-id': 'trusted-user' })
        return Response.json(body)
    }))
    for (const status of ['created', 'pending', 'failed', 'fulfilled', 'review']) {
        body = { id, status }
        const response = await GET(request, { params: Promise.resolve({ id }) })
        expect(response.status).toBe(200)
        expect(response.headers.get('cache-control')).toBe('no-store')
        expect(await response.json()).toEqual({ status })
    }
    body = { id, status: 'success' }
    expect((await GET(request, { params: Promise.resolve({ id }) })).status).toBe(503)
    body = { id: 'other', status: 'fulfilled' }
    expect((await GET(request, { params: Promise.resolve({ id }) })).status).toBe(503)
    setEnvironmentVariable('NODE_ENV', 'production')
    expect((await GET(request, { params: Promise.resolve({ id }) })).status).toBe(503)
})
