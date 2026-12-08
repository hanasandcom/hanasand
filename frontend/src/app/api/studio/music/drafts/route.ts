import { NextRequest, NextResponse } from 'next/server'
import { authorizeStudioMusic, studioMusicApiUrl, studioMusicHeaders } from '@/utils/studioMusicProxy'
export const dynamic = 'force-dynamic'
export const maxDuration = 300
export async function POST(request: NextRequest) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    const body = await request.json().catch(() => null)
    if (!body || typeof body.audioBase64 !== 'string' || body.audioBase64.length > 70_000_000) return NextResponse.json({ error: 'Invalid audio payload.' }, { status: 413 })
    try {
        const response = await fetch(studioMusicApiUrl('drafts'), { method: 'POST', headers: await studioMusicHeaders(access.identity, true), body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(120000) })
        return NextResponse.json(await response.json(), { status: response.status, headers: { 'Cache-Control': 'no-store' } })
    } catch { return NextResponse.json({ error: 'Draft could not be saved.' }, { status: 503 }) }
}
