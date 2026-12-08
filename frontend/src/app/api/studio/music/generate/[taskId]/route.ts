import { NextRequest, NextResponse } from 'next/server'
import { authorizeStudioMusic, studioMusicApiUrl, studioMusicHeaders } from '@/utils/studioMusicProxy'
import { musicGeneratorForTask } from '@/utils/studioMusicGenerator'
export const dynamic = 'force-dynamic'
export const maxDuration = 300
const auth = (): Record<string, string> => process.env.ACESTEP_API_KEY ? { Authorization: `Bearer ${process.env.ACESTEP_API_KEY}` } : {}
export async function GET(request: NextRequest, context: { params: Promise<{ taskId: string }> }) {
    const access = await authorizeStudioMusic(request)
    if ('response' in access) return access.response
    const { taskId } = await context.params
    const generator = musicGeneratorForTask(taskId)
    if (!generator) return NextResponse.json({ error: 'Invalid generation task.' }, { status: 400 })
    try {
        const response = await fetch(`${generator.base}/query_result`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify({ task_id_list: [generator.id] }), cache: 'no-store', signal: AbortSignal.timeout(15000) })
        const payload = await response.json() as { data?: Array<{ status?: number, result?: string, progress_text?: string }>, error?: string }
        if (!response.ok) return NextResponse.json({ error: payload.error || 'Could not read generation status.' }, { status: response.status })
        const task = payload.data?.[0]
        if (!task) return NextResponse.json({ status: 'queued', progress: 0 })
        if (task.status === 0) return NextResponse.json({ status: 'running', progress: task.progress_text || 'Generating your sound…' })
        const result = JSON.parse(task.result || '[]') as Array<{ file?: string, status?: number, prompt?: string, lyrics?: string, metas?: Record<string, unknown>, error?: string }>
        const audio = result.find(item => item.file)
        if (task.status !== 1 || !audio?.file) return NextResponse.json({ status: 'failed', error: result[0]?.error || 'Generation failed. Try a shorter prompt or lower duration.' })
        const filePath = audio.file.startsWith('/v1/audio?') ? new URL(audio.file, generator.base).searchParams.get('path') : audio.file
        if (!filePath) return NextResponse.json({ status: 'failed', error: 'Generator returned an invalid audio path.' })
        const audioResponse = await fetch(`${generator.base}/v1/audio?path=${encodeURIComponent(filePath)}`, { headers: auth(), cache: 'no-store', signal: AbortSignal.timeout(30000) })
        if (!audioResponse.ok) return NextResponse.json({ status: 'failed', error: 'Generated audio could not be downloaded from ACE-Step.' })
        const bytes = Buffer.from(await audioResponse.arrayBuffer())
        if (bytes.length > 52_428_800) return NextResponse.json({ status: 'failed', error: 'Generated file exceeds the 50 MB library limit.' })
        const metadata = audio.metas || {}
        const save = await fetch(studioMusicApiUrl('drafts'), { method: 'POST', headers: await studioMusicHeaders(access.identity, true), body: JSON.stringify({ taskId, title: (audio.prompt || 'Untitled sound').slice(0, 80), prompt: audio.prompt || '', lyrics: audio.lyrics || '', mimeType: audioResponse.headers.get('content-type') || 'audio/mpeg', audioBase64: bytes.toString('base64'), durationSeconds: Number(metadata.duration) || null, parameters: metadata }), cache: 'no-store', signal: AbortSignal.timeout(120000) })
        const saved = await save.json() as { item?: { id: string }, error?: string }
        if (!save.ok || !saved.item?.id) return NextResponse.json({ status: 'failed', error: saved.error || 'Generated audio could not be saved as a draft.' }, { status: save.status || 502 })
        return NextResponse.json({ status: 'complete', itemId: saved.item.id })
    } catch { return NextResponse.json({ error: 'Local ACE-Step connection was interrupted.' }, { status: 503 }) }
}
