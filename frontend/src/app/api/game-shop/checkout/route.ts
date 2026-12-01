import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'
import { startTestCheckout } from '../checkout-draft'

export const dynamic = 'force-dynamic'
const unavailable = () => NextResponse.json({ error: 'Checkout is unavailable.' }, { status: 503, headers: { 'cache-control': 'no-store' } })

/** Local synthetic integration only. This route cannot be enabled in production. */
export async function POST(request: NextRequest) {
    const session = await requireApiSession(request)
    if ('response' in session) return session.response
    if (process.env.NODE_ENV === 'production' || process.env.GAME_WALLET_TEST_ENABLED !== 'true' || process.env.GAME_WALLET_SYNTHETIC_CHECKOUT !== 'true') return unavailable()
    if (request.headers.get('origin') !== request.nextUrl.origin || !['localhost', '127.0.0.1', '[::1]'].includes(request.nextUrl.hostname)) return unavailable()
    const base = process.env.GAME_SERVER_INTERNAL_URL
    const secret = process.env.GAME_LINK_SECRET
    if (!base || !secret) return unavailable()
    try {
        const target = new URL(base)
        if (target.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) || target.username || target.password) return unavailable()
        const body: unknown = await request.json()
        if (!body || typeof body !== 'object' || Array.isArray(body)) return unavailable()
        const input = body as Record<string, unknown>
        if (Object.keys(input).length !== 2 || typeof input.productKey !== 'string' || typeof input.retryKey !== 'string') return unavailable()
        const result = await startTestCheckout({ base, secret, identity: session.identity.id, productKey: input.productKey, retryKey: input.retryKey })
        return NextResponse.json(result, { headers: { 'cache-control': 'no-store' } })
    } catch { return unavailable() }
}
