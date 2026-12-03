import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'

export const dynamic = 'force-dynamic'
const unavailable = () => NextResponse.json({ error: 'Game balances and the shop are currently unavailable.' }, {
    status: 503, headers: { 'cache-control': 'no-store' },
})

export async function GET(request: NextRequest) {
    const session = await requireApiSession(request)
    if ('response' in session) return session.response
    const base = process.env.GAME_SERVER_INTERNAL_URL
    const secret = process.env.GAME_LINK_SECRET
    if (process.env.NODE_ENV === 'production' || process.env.GAME_WALLET_TEST_ENABLED !== 'true' || !base || !secret) return unavailable()
    try {
        const response = await fetch(`${base.replace(/\/$/, '')}/wallet/account`, {
            cache: 'no-store', signal: AbortSignal.timeout(5000),
            headers: { 'x-game-link-secret': secret, 'x-hanasand-user-id': session.identity.id },
        })
        if (!response.ok) return unavailable()
        const account: unknown = await response.json()
        if (!account || typeof account !== 'object') return unavailable()
        const { status, coins } = account as Record<string, unknown>
        if ((status === 'unlinked' || status === 'migration_pending' || status === 'review') && coins === null) {
            return NextResponse.json({ state: status }, { headers: { 'cache-control': 'no-store' } })
        }
        if (status === 'linked' && typeof coins === 'number' && Number.isSafeInteger(coins) && coins >= 0) {
            return NextResponse.json({ state: 'linked', gold: coins }, { headers: { 'cache-control': 'no-store' } })
        }
        return unavailable()
    } catch { return unavailable() }
}
