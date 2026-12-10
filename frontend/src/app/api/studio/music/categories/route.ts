import { NextRequest, NextResponse } from 'next/server'
import {
    authorizeStudioMusic,
    studioMusicApiUrl,
    studioMusicHeaders,
} from '@/utils/studioMusicProxy'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    try {
        const response = await fetch(studioMusicApiUrl('categories'), {
            headers: await studioMusicHeaders(access.identity),
            cache: 'no-store',
            signal: AbortSignal.timeout(15000),
        })
        return NextResponse.json(await response.json(), {
            status: response.status,
            headers: { 'Cache-Control': 'no-store' },
        })
    } catch {
        return NextResponse.json(
            { error: 'Music categories are temporarily unavailable.' },
            { status: 503 },
        )
    }
}

export async function POST(request: NextRequest) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    const body = await request.json().catch(() => null)
    try {
        const response = await fetch(studioMusicApiUrl('categories'), {
            method: 'POST',
            headers: await studioMusicHeaders(access.identity, true),
            body: JSON.stringify(body),
            cache: 'no-store',
            signal: AbortSignal.timeout(15000),
        })
        return NextResponse.json(await response.json(), {
            status: response.status,
            headers: { 'Cache-Control': 'no-store' },
        })
    } catch {
        return NextResponse.json(
            { error: 'Music categories could not be updated.' },
            { status: 503 },
        )
    }
}
