import { NextRequest, NextResponse } from 'next/server'
import { authorizeStudioMusic } from '@/utils/studioMusicProxy'
import { musicGenerators } from '@/utils/studioMusicGenerator'
export const dynamic = 'force-dynamic'
export async function GET(request: NextRequest) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    try {
        const generators = musicGenerators()
        const results = await Promise.all(generators.map(async generator => {
            const response = await fetch(`${generator.base}/health`, { headers: process.env.ACESTEP_API_KEY ? { Authorization: `Bearer ${process.env.ACESTEP_API_KEY}` } : {}, cache: 'no-store', signal: AbortSignal.timeout(3000) })
            return response.ok
        }))
        const ready = results.every(Boolean)
        return NextResponse.json({ ready }, { status: ready ? 200 : 503, headers: { 'Cache-Control': 'no-store' } })
    } catch { return NextResponse.json({ ready: false }, { status: 503, headers: { 'Cache-Control': 'no-store' } }) }
}
