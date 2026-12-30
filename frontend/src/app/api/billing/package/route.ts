import { reservePayment } from '../reserve'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import { authApiUrl } from '@/utils/auth/authApiUrl'
import serverDeviceProofHeaders from '@/utils/auth/serverDeviceProofHeaders'
import tokenIsValid from '@/utils/proxy/tokenIsValid'
import { estimate, packageId, packages, starter, type Package } from '@/app/pricing/estimate'

function error(status: number, message: string) {
    return NextResponse.json({ error: message }, { status })
}

export async function POST(request: Request) {
    const site = new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://hanasand.com').origin
    if (request.headers.get('origin') !== site || !request.headers.get('content-type')?.startsWith('application/json')) return error(403, 'Invalid origin.')
    const input = await request.json().catch(() => null)
    const limits: Package = input?.limits
    const quote = estimate(limits)
    if (!quote || limits.compute < starter.compute || input.total !== quote.total || !packages.includes(input.name))
        return error(400, 'Invalid package or outdated price.')
    const store = await cookies()
    const id = store.get('id')?.value
    const token = store.get('access_token')?.value
    if (!id || !token || !(await tokenIsValid(token, id)).valid) return error(401, 'Sign in required.')
    const secret = process.env.STRIPE_SECRET_KEY
    if (!secret || !process.env.STRIPE_WEBHOOK_SECRET) return error(503, 'Billing unavailable.')
    const billing = await fetch(authApiUrl().replace(/\/$/, '') + '/billing/subscription', {
        headers: { ...await serverDeviceProofHeaders({ id, token }), Authorization: 'Bearer ' + token, id },
        cache: 'no-store', signal: AbortSignal.timeout(10000),
    })
    if (!billing.ok) return error(503, 'Cannot verify current subscriptions.')
    const status = await billing.json()
    if (status.packageSubscription) return error(409, 'Manage your existing package.')
    if (status.checkoutLimit != null && quote.total > status.checkoutLimit) return error(422,
        'Above your checkout limit. See Usage & billing.')
    const selection = JSON.stringify(Object.fromEntries((Object.keys(starter) as (keyof Package)[]).map(key => [key, limits[key]])))
    const body = new URLSearchParams({
        mode: 'subscription',
        'line_items[0][price_data][currency]': 'nok',
        'line_items[0][price_data][unit_amount]': String(quote.total * 100),
        'line_items[0][price_data][recurring][interval]': 'month',
        'line_items[0][price_data][product_data][name]': 'Hanasand · ' + quote.name,
        'line_items[0][price_data][product_data][description]': [
            limits.seats + ' seats', limits.ai + 'M tokens', limits.compute + ' instances', limits.logs + ' GB logs',
            limits.browser + ' sandbox runs', limits.checks + ' checks', limits.intel + ' searches/day',
            limits.monitoring + ' watch terms', limits.scanner + ' targets',
        ].join(' · '),
        'line_items[0][quantity]': '1',
        success_url: site + '/purchase?session_id={CHECKOUT_SESSION_ID}',
        cancel_url: site + '/pricing?resume=1',
    })
    for (const [key, value] of Object.entries({ user_id: id, plan_id: packageId, tier: quote.name,
        rates: 'bundles-2', package_v1: selection })) {
        body.set('metadata[' + key + ']', value)
        body.set('subscription_data[metadata][' + key + ']', value)
    }
    const unique = await reservePayment(id,token,body,quote.total,limits)
    if (typeof unique !== 'string') return unique
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST', headers: { Authorization: 'Bearer ' + secret, 'Idempotency-Key': unique },
        body, cache: 'no-store', signal: AbortSignal.timeout(15000),
    })
    const session = await response.json()
    if (!response.ok || !session.url) return error(502, 'Stripe checkout unavailable.')
    return NextResponse.json({ url: session.url }, { headers: { 'Cache-Control': 'no-store' } })
}
