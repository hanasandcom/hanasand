import { NextRequest, NextResponse } from 'next/server'
import { authorizeStudioMusic, studioMusicApiUrl, studioMusicHeaders } from '@/utils/studioMusicProxy'
export const dynamic = 'force-dynamic'
export async function GET(request: NextRequest, context: { params: Promise<{ bucket: string, id: string }> }) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    const { bucket, id } = await context.params
    try {
        const response = await fetch(studioMusicApiUrl(`audio/${encodeURIComponent(bucket)}/${encodeURIComponent(id)}`), { headers: await studioMusicHeaders(access.identity), cache: 'no-store', signal: AbortSignal.timeout(20000) })
        if (!response.ok) return new NextResponse(null, { status: response.status })
        return new NextResponse(response.body, { headers: { 'Content-Type': response.headers.get('content-type') || 'audio/mpeg', 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } })
    } catch { return new NextResponse(null, { status: 503 }) }
}
