import { NextRequest, NextResponse } from 'next/server'
import { authorizeStudioMusic, studioMusicApiUrl, studioMusicHeaders } from '@/utils/studioMusicProxy'
export const dynamic = 'force-dynamic'
export async function PATCH(request: NextRequest, context: { params: Promise<{ bucket: string, id: string }> }) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    const { bucket, id } = await context.params
    const body = await request.json().catch(() => null)
    try {
        const response = await fetch(studioMusicApiUrl(`items/${encodeURIComponent(bucket)}/${encodeURIComponent(id)}`), { method: 'PATCH', headers: await studioMusicHeaders(access.identity, true), body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(20000) })
        return NextResponse.json(await response.json(), { status: response.status, headers: { 'Cache-Control': 'no-store' } })
    } catch { return NextResponse.json({ error: 'Library item could not be updated.' }, { status: 503 }) }
}
