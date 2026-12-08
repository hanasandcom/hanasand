import { NextRequest, NextResponse } from 'next/server'
import { authorizeStudioMusic, studioMusicApiUrl, studioMusicHeaders } from '@/utils/studioMusicProxy'
export const dynamic = 'force-dynamic'
export async function GET(request: NextRequest) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    try {
        const bucket = request.nextUrl.searchParams.get('bucket') || 'drafts'
        const response = await fetch(`${studioMusicApiUrl('items')}?bucket=${encodeURIComponent(bucket)}`, { headers: await studioMusicHeaders(access.identity), cache: 'no-store', signal: AbortSignal.timeout(15000) })
        return NextResponse.json(await response.json(), { status: response.status, headers: { 'Cache-Control': 'no-store' } })
    } catch { return NextResponse.json({ error: 'Music library is temporarily unavailable.' }, { status: 503 }) }
}
