import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
    const session = await requireApiSession(request)
    if ('response' in session) return session.response
    return NextResponse.json({ error: 'Game balances and the shop are currently unavailable.' }, {
        status: 503, headers: { 'cache-control': 'no-store' },
    })
}
