import { expect, mock, test } from 'bun:test'
import { NextRequest } from 'next/server'
import { createHmac } from 'node:crypto'

// Run only against the explicitly identified disposable localhost harness.
const enabled = process.env.RUN_GAME_SHOP_LOCAL_INTEGRATION === '1'
let identity = 'local_fixture'

test.skipIf(!enabled)('website proxies communicate with the disposable game server and retry one synthetic order', async () => {
    mock.module('@/utils/proxy/requireApiSession', () => ({ default: async () => ({ identity: { id: identity, token: 'synthetic' } }) }))
    const { GET: account } = await import('../src/app/api/game-shop/route')
    const { GET: catalog } = await import('../src/app/api/game-shop/catalog/route')
    const { POST: checkout } = await import('../src/app/api/game-shop/checkout/route')
    const { GET: orderStatus } = await import('../src/app/api/game-shop/orders/[id]/route')
    expect(process.env.GAME_SERVER_INTERNAL_URL).toBe('http://127.0.0.1:18779')
    expect(process.env.NODE_ENV).not.toBe('production')
    const read = new NextRequest('http://localhost:3217/api/game-shop')
    const balance = await account(read)
    expect(balance.status).toBe(200)
    expect(await balance.json()).toEqual({ state: 'linked', gold: 0 })
    const listing = await catalog(read)
    expect(listing.status).toBe(200)
    const products = (await listing.json()).products
    expect(products).toEqual([{ key: 'synthetic_gold', amount: 99, currency: 'usd', gold: 10 }])
    const retryKey = crypto.randomUUID()
    const makeRequest = () => new NextRequest('http://localhost:3217/api/game-shop/checkout', {
        method: 'POST', headers: { origin: 'http://localhost:3217', 'content-type': 'application/json' },
        body: JSON.stringify({ productKey: 'synthetic_gold', retryKey }),
    })
    const first = await checkout(makeRequest())
    expect(first.status).toBe(200)
    const created = await first.json()
    expect(created.checkoutUrl).toStartWith('https://checkout.stripe.com/c/pay/cs_test_')
    const statusRequest = new NextRequest(`http://localhost:3217/api/game-shop/orders/${created.id}`)
    const status = await orderStatus(statusRequest, { params: Promise.resolve({ id: created.id }) })
    expect(status.status).toBe(200)
    expect(await status.json()).toEqual({ status: 'created' })
    const retry = await checkout(makeRequest())
    expect(retry.status).toBe(200)
    expect(await retry.json()).toEqual(created)
    // The harness verifies the exact webhook bytes but injects synthetic provider state.
    const event = async (kind: 'paid' | 'refunded', user = 'local_fixture', valid = true) => {
        const payload = JSON.stringify({
            id: `evt_${kind === 'paid' ? 'paid' : 'refund'}_${created.id}`, object: 'event', livemode: false,
            type: kind === 'paid' ? 'checkout.session.completed' : 'charge.refunded',
            data: { object: { id: `${kind === 'paid' ? 'cs_test_synthetic' : 'ch_synthetic'}_${created.id}` } },
        })
        const signature = createHmac('sha256', 'whsec_synthetic_fixture').update(`1000.${payload}`).digest('hex')
        return fetch(`http://127.0.0.1:18779/_synthetic/signed/${created.id}/${kind}`, {
            method: 'POST', headers: { 'content-type': 'application/json', 'x-game-link-secret': process.env.GAME_LINK_SECRET!, 'x-hanasand-user-id': user, 'stripe-signature': `t=1000,v1=${valid ? signature : '00'}` }, body: payload,
        })
    }
    expect((await event('paid', 'different_fixture')).ok).toBe(false)
    expect((await event('paid', 'local_fixture', false)).ok).toBe(false)
    expect(await (await account(read)).json()).toEqual({ state: 'linked', gold: 0 })
    expect((await event('paid')).ok).toBe(true)
    expect((await event('paid')).ok).toBe(true)
    expect(await (await account(read)).json()).toEqual({ state: 'linked', gold: 10 })
    expect(await (await orderStatus(statusRequest, { params: Promise.resolve({ id: created.id }) })).json()).toEqual({ status: 'fulfilled' })
    identity = 'different_fixture'
    expect((await checkout(makeRequest())).status).toBe(503)
    expect((await orderStatus(statusRequest, { params: Promise.resolve({ id: created.id }) })).status).toBe(503)
    expect((await event('refunded', 'different_fixture')).ok).toBe(false)
    identity = 'local_fixture'
    expect((await event('refunded')).ok).toBe(true)
    expect((await event('refunded')).ok).toBe(true)
    expect(await (await account(read)).json()).toEqual({ state: 'review' })
    expect(await (await orderStatus(statusRequest, { params: Promise.resolve({ id: created.id }) })).json()).toEqual({ status: 'review' })
})
