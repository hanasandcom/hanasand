import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'

export const dynamic = 'force-dynamic'
const unavailable = () => NextResponse.json({ error: 'Purchase status is unavailable.' }, { status: 503, headers: { 'cache-control': 'no-store' } })
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Local synthetic integration only; order ownership is checked by the game server. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    const session = await requireApiSession(request)
    if ('response' in session) return session.response
    if (process.env.NODE_ENV === 'production' || process.env.GAME_WALLET_TEST_ENABLED !== 'true' || process.env.GAME_WALLET_SYNTHETIC_CHECKOUT !== 'true') return unavailable()
    if (!['localhost', '127.0.0.1', '[::1]'].includes(request.nextUrl.hostname)) return unavailable()
    const { id } = await params
    const base = process.env.GAME_SERVER_INTERNAL_URL
    const secret = process.env.GAME_LINK_SECRET
    if (!uuid.test(id) || !base || !secret) return unavailable()
    try {
        const target = new URL(base)
        if (target.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(target.hostname) || target.username || target.password) return unavailable()
        const response = await fetch(`${base.replace(/\/$/, '')}/wallet/orders/${id}`, {
            cache: 'no-store', signal: AbortSignal.timeout(5000),
            headers: { 'x-game-link-secret': secret, 'x-hanasand-user-id': session.identity.id },
        })
        if (!response.ok) return unavailable()
        const value: unknown = await response.json()
        if (!value || typeof value !== 'object') return unavailable()
        const order = value as Record<string, unknown>
        if (order.id !== id || !['created', 'pending', 'failed', 'fulfilled', 'review'].includes(String(order.status))) return unavailable()
        return NextResponse.json({ status: order.status }, { headers: { 'cache-control': 'no-store' } })
    } catch { return unavailable() }
}
