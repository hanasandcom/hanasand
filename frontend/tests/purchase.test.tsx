import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { verifiedOrder } from '../src/app/purchase/order'
import Welcome, { PurchaseView } from '../src/app/purchase/welcome'
import Refund from '../src/app/dashboard/subscription/refund'

const order = {
    metadata: { user_id: 'owner', plan_id: 'workspace-package' }, mode: 'subscription', status: 'complete',
    payment_status: 'paid', currency: 'nok', subscription: 'sub_1', amount_total: 4900, livemode: true,
    invoice: { hosted_invoice_url: 'https://invoice.stripe.com/test' },
}

test('checkout requires a completed, paid subscription for the signed-in user', () => {
    expect(verifiedOrder(order, 'other')).toBeUndefined()
    for (const change of [{ status: 'open' }, { payment_status: 'unpaid' }, { subscription: '' }, { currency: 'usd' }])
        expect(verifiedOrder({ ...order, ...change }, 'owner')).toBeUndefined()
    expect(verifiedOrder({ ...order, invoice: { hosted_invoice_url: 'https://example.com' } }, 'owner')?.invoice).toBeUndefined()
})

test('payment is acknowledged while access is pending', () => {
    const html = renderToStaticMarkup(<Welcome {...verifiedOrder(order, 'owner')!}/>)
    expect(html).toContain('Payment received · 49 kr')
    expect(html).toContain('View receipt')
    expect(html).toContain('Activating')
    expect(html).not.toContain('is active')
})

test('refund review is separate from cancellation', () => {
    const html = renderToStaticMarkup(<Refund plan='Starter'/>)
    expect(html).toContain('leaves renewal unchanged')
    expect(html).toContain('Send for review')
})

test('activated Starter links to products and shows included tokens', () => {
    const access = { planId: 'workspace-package', quotas: { tier: 'Starter', aiTokens: 5000000, subscriptionId: 'sub_1' } }
    const html = renderToStaticMarkup(<PurchaseView {...verifiedOrder(order, 'owner')!} access={access}
        waiting={false} onRetry={() => undefined}/>)
    expect(html).toContain('Starter is active')
    expect(html).toContain('5,000,000')
    for (const route of ['/ai', '/sandbox', '/watchlists', '/intelligence', '/subscription'])
        expect(html).toContain('href="' + route + '"')
})

test('paid workspace has guided setup for each goal', () => {
    const html = renderToStaticMarkup(<PurchaseView {...verifiedOrder(order, 'owner')!}
        access={{planId:'workspace-package', quotas:{tier:'Starter'}}} waiting={false} onRetry={() => undefined}/>)
    for (const goal of ['build', 'deploy', 'monitor']) expect(html).toContain('/setup?goal=' + goal)
    const monitor = renderToStaticMarkup(<PurchaseView {...verifiedOrder(order, 'owner')!} plan='monitoring'
        access={{planId:'monitoring', quotas:{}}} waiting={false} onRetry={() => undefined}/>)
    expect(monitor).not.toContain('/setup?goal=')
})
