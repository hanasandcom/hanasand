import { afterAll, expect, mock, test } from 'bun:test'
import { startTestCheckout } from '../src/app/api/game-shop/checkout-draft'
import { asFetch } from './helpers/fetch'

const original = globalThis.fetch
const orderId = '01234567-89ab-4def-8123-456789abcdef'
const options = { base: 'http://game.internal', secret: 'server-secret', identity: 'trusted-player', productKey: 'pack', retryKey: '12345678-1234-4234-8234-123456789abc' }
afterAll(() => { globalThis.fetch = asFetch(original) })

test('test checkout uses the same identity and retry key and only returns a bound Stripe test URL', async () => {
    let checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_fixture'
    let returnedId = orderId
    let calls = 0
    globalThis.fetch = asFetch(mock(async (input, init) => {
        calls++
        expect(init?.headers).toEqual({ 'content-type': 'application/json', 'x-game-link-secret': 'server-secret', 'x-hanasand-user-id': 'trusted-player' })
        if (String(input).endsWith('/wallet/orders')) {
            expect(JSON.parse(String(init?.body))).toEqual({ product_key: 'pack', retry_key: options.retryKey })
            return Response.json({ id: orderId, status: 'created' })
        }
        expect(String(input)).toBe(`http://game.internal/wallet/orders/${orderId}/checkout`)
        expect(init?.body).toBeUndefined()
        return Response.json({ id: returnedId, checkout_url: checkoutUrl })
    }))
    expect(await startTestCheckout(options)).toEqual({ id: orderId, checkoutUrl })
    checkoutUrl = 'https://checkout.stripe.com.evil.test/c/pay/cs_test_fixture'
    await expect(startTestCheckout(options)).rejects.toThrow()
    checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_live_fixture'
    await expect(startTestCheckout(options)).rejects.toThrow()
    checkoutUrl = 'https://checkout.stripe.com/c/pay/cs_test_fixture'
    returnedId = 'ffffffff-ffff-4fff-8fff-ffffffffffff'
    await expect(startTestCheckout(options)).rejects.toThrow()
    await expect(startTestCheckout({ ...options, productKey: '../other' })).rejects.toThrow()
    expect(calls).toBe(8)
})
