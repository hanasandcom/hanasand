import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'

export const dynamic = 'force-dynamic'
const unavailable = () => NextResponse.json({ error: 'Offers are currently unavailable.' }, { status: 503, headers: { 'cache-control': 'no-store' } })

export async function GET(request: NextRequest) {
    const session = await requireApiSession(request)
    if ('response' in session) return session.response
    const base = process.env.GAME_SERVER_INTERNAL_URL
    const secret = process.env.GAME_LINK_SECRET
    if (process.env.NODE_ENV === 'production' || process.env.GAME_WALLET_TEST_ENABLED !== 'true' || !base || !secret) return unavailable()
    try {
        const response = await fetch(`${base.replace(/\/$/, '')}/wallet/catalog`, {
            cache: 'no-store', signal: AbortSignal.timeout(5000),
            headers: { 'x-game-link-secret': secret, 'x-hanasand-user-id': session.identity.id },
        })
        if (!response.ok) return unavailable()
        const products: unknown = await response.json()
        if (!Array.isArray(products) || products.length > 100) return unavailable()
        const safe = products.map(product => {
            if (!product || typeof product !== 'object') return null
            const { key, amount_minor: amount, currency, coins } = product as Record<string, unknown>
            if (typeof key !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(key) ||
                typeof amount !== 'number' || !Number.isSafeInteger(amount) || amount <= 0 ||
                typeof coins !== 'number' || !Number.isSafeInteger(coins) || coins <= 0 ||
                typeof currency !== 'string' || !['usd', 'eur', 'nok'].includes(currency)) return null
            return { key, amount, currency, gold: coins }
        })
        if (safe.some(product => product === null) || new Set(safe.map(product => product?.key)).size !== safe.length) return unavailable()
        return NextResponse.json({ products: safe }, { headers: { 'cache-control': 'no-store' } })
    } catch { return unavailable() }
}
