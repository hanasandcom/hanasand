import { NextRequest, NextResponse } from 'next/server'
import { authorizeStudioMusic, studioMusicApiUrl, studioMusicHeaders } from '@/utils/studioMusicProxy'
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    try {
        const response = await fetch(studioMusicApiUrl('preferences'), { headers: await studioMusicHeaders(access.identity), cache: 'no-store', signal: AbortSignal.timeout(15000) })
        return NextResponse.json(await response.json(), { status: response.status, headers: { 'Cache-Control': 'no-store' } })
    } catch { return NextResponse.json({ error: 'Music preferences are temporarily unavailable.' }, { status: 503 }) }
}

export async function PUT(request: NextRequest) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    const body = await request.json().catch(() => null)
    try {
        const response = await fetch(studioMusicApiUrl('preferences'), { method: 'PUT', headers: await studioMusicHeaders(access.identity, true), body: JSON.stringify(body), cache: 'no-store', signal: AbortSignal.timeout(15000) })
        return NextResponse.json(await response.json(), { status: response.status, headers: { 'Cache-Control': 'no-store' } })
    } catch { return NextResponse.json({ error: 'Music preferences could not be saved.' }, { status: 503 }) }
}
