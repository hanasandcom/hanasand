// Not registered as a route: webhook and reversal handling must be ready first.
// The caller must authenticate the session and retain retryKey across retries.
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function startTestCheckout(options: {
    base: string, secret: string, identity: string, productKey: string, retryKey: string,
}): Promise<{ id: string, checkoutUrl: string }> {
    const { base, secret, identity, productKey, retryKey } = options
    if (!base || !secret || !identity || !/^[a-zA-Z0-9_-]{1,100}$/.test(productKey) || !uuid.test(retryKey)) throw new Error('Checkout unavailable')
    const root = base.replace(/\/$/, '')
    const headers = { 'content-type': 'application/json', 'x-game-link-secret': secret, 'x-hanasand-user-id': identity }
    const orderResponse = await fetch(`${root}/wallet/orders`, {
        method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(5000), headers,
        body: JSON.stringify({ product_key: productKey, retry_key: retryKey }),
    })
    if (!orderResponse.ok) throw new Error('Checkout unavailable')
    const order: unknown = await orderResponse.json()
    if (!order || typeof order !== 'object') throw new Error('Checkout unavailable')
    const { id, status } = order as Record<string, unknown>
    if (typeof id !== 'string' || !uuid.test(id) || status !== 'created') throw new Error('Checkout unavailable')
    const checkoutResponse = await fetch(`${root}/wallet/orders/${id}/checkout`, {
        method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(20000), headers,
    })
    if (!checkoutResponse.ok) throw new Error('Checkout unavailable')
    const checkout: unknown = await checkoutResponse.json()
    if (!checkout || typeof checkout !== 'object') throw new Error('Checkout unavailable')
    const result = checkout as Record<string, unknown>
    if (result.id !== id || typeof result.checkout_url !== 'string') throw new Error('Checkout unavailable')
    const url = new URL(result.checkout_url)
    if (url.protocol !== 'https:' || url.hostname !== 'checkout.stripe.com' || url.port || url.username || url.password || !url.pathname.startsWith('/c/pay/cs_test_')) throw new Error('Checkout unavailable')
    return { id, checkoutUrl: url.href }
}
