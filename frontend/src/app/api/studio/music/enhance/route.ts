import { NextRequest, NextResponse } from 'next/server'
import { authorizeStudioMusic } from '@/utils/studioMusicProxy'
import { selectMusicGenerator } from '@/utils/studioMusicGenerator'
export const dynamic = 'force-dynamic'
export async function POST(request: NextRequest) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    const body = await request.json().catch(() => ({})) as { prompt?: string, lyrics?: string }
    try {
        const generator = selectMusicGenerator()
        const response = await fetch(`${generator.base}/format_input`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(process.env.ACESTEP_API_KEY ? { Authorization: `Bearer ${process.env.ACESTEP_API_KEY}` } : {}) }, body: JSON.stringify({ prompt: (body.prompt || '').slice(0, 4000), lyrics: (body.lyrics || '').slice(0, 12000), param_obj: JSON.stringify({ duration: 30, bpm: 72, language: 'en' }) }), cache: 'no-store', signal: AbortSignal.timeout(120000) })
        const payload = await response.json().catch(() => ({})) as { data?: unknown, error?: string, detail?: string }
        if (!response.ok || !payload.data) return NextResponse.json({ error: payload.detail || payload.error || 'Caption enhancement is unavailable.' }, { status: response.ok ? 503 : response.status })
        return NextResponse.json(payload.data)
    } catch { return NextResponse.json({ error: 'Caption enhancement needs the local ACE-Step REST API.' }, { status: 503 }) }
}
