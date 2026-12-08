import { NextRequest, NextResponse } from 'next/server'
import { authorizeStudioMusic, studioMusicApiUrl, studioMusicHeaders } from '@/utils/studioMusicProxy'
import { routedMusicTaskId, selectMusicGenerator } from '@/utils/studioMusicGenerator'
export const dynamic = 'force-dynamic'
export const maxDuration = 60
function headers(): Record<string, string> { return { 'Content-Type': 'application/json', ...(process.env.ACESTEP_API_KEY ? { Authorization: `Bearer ${process.env.ACESTEP_API_KEY}` } : {}) } }
export async function POST(request: NextRequest) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    const body = await request.json().catch(() => null) as { prompt?: string, lyrics?: string, thinking?: boolean, bpm?: number, duration?: number, remixAudio?: string } | null
    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim().slice(0, 4000) : ''
    if (!body || !prompt) return NextResponse.json({ error: 'Describe the sound you want first.' }, { status: 400 })
    const generator = selectMusicGenerator()
    try {
        let response: Response
        if (typeof body?.remixAudio === 'string') {
            const [bucket, id] = body.remixAudio.split(':')
            if (!['drafts', 'music', 'effects'].includes(bucket) || !id) return NextResponse.json({ error: 'Choose a valid source track to remix.' }, { status: 400 })
            const audioResponse = await fetch(studioMusicApiUrl(`audio/${encodeURIComponent(bucket)}/${encodeURIComponent(id)}`), { headers: await studioMusicHeaders(access.identity), cache: 'no-store' })
            if (!audioResponse.ok) return NextResponse.json({ error: 'Could not load the selected audio for remix.' }, { status: audioResponse.status })
            const form = new FormData()
            form.set('prompt', prompt)
            form.set('lyrics', typeof body.lyrics === 'string' ? body.lyrics : '')
            form.set('thinking', String(body.thinking === true))
            form.set('task_type', 'cover')
            form.set('audio_cover_strength', '0.65')
            form.set('src_audio', new File([await audioResponse.blob()], 'source.mp3', { type: audioResponse.headers.get('content-type') || 'audio/mpeg' }))
            response = await fetch(`${generator.base}/release_task`, { method: 'POST', headers: process.env.ACESTEP_API_KEY ? { Authorization: `Bearer ${process.env.ACESTEP_API_KEY}` } : {}, body: form, cache: 'no-store', signal: AbortSignal.timeout(30000) })
        } else {
            response = await fetch(`${generator.base}/release_task`, { method: 'POST', headers: headers(), body: JSON.stringify({ prompt, lyrics: typeof body.lyrics === 'string' ? body.lyrics.slice(0, 12000) : '', thinking: body.thinking === true, bpm: Number.isInteger(body.bpm) ? body.bpm : 72, audio_duration: Number.isFinite(body.duration) ? Math.min(180, Math.max(10, Number(body.duration))) : 135, batch_size: 1, audio_format: 'mp3', use_random_seed: true }), cache: 'no-store', signal: AbortSignal.timeout(30000) })
        }
        const payload = await response.json().catch(() => ({})) as { data?: { task_id?: string }, error?: string, detail?: string }
        const taskId = payload.data?.task_id
        if (!response.ok || !taskId) return NextResponse.json({ error: payload.detail || payload.error || `Generator returned ${response.status}.` }, { status: response.ok ? 502 : response.status })
        return NextResponse.json({ taskId: routedMusicTaskId(generator.index, taskId) })
    } catch {
        return NextResponse.json({ error: 'Local ACE-Step is not responding. Start its REST API on port 8001, then try again.' }, { status: 503 })
    }
}
