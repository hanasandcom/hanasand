import { createHmac, timingSafeEqual } from 'node:crypto'
import { comparePromptItems } from './ordering.ts'
import { promptPortalWorkerToken, readPromptPortalState, writePromptPortalState, verifyWorkerToken } from './store.ts'
import type { PromptPortalFile, PromptPortalItem } from './store.ts'

function signature(itemId: string, fileId: string, expires: string) {
    const secret = promptPortalWorkerToken()
    if (!secret) throw new Error('Worker not configured')
    return createHmac('sha256', secret).update(JSON.stringify([itemId, fileId, expires])).digest('hex')
}

export function validFileGrant(params: URLSearchParams) {
    const expires = params.get('expires') || ''
    const grant = params.get('grant') || ''
    if (!/^[0-9]{13}$/.test(expires) || Number(expires) <= Date.now() || !/^[a-f0-9]{64}$/.test(grant)) return false
    if (!promptPortalWorkerToken()) return false
    const expected = signature(params.get('itemId') || '', params.get('fileId') || '', expires)
    return timingSafeEqual(Buffer.from(expected), Buffer.from(grant))
}

function attachment(itemId: string, file: PromptPortalFile) {
    const expires = String(Date.now() + 600_000)
    const grant = signature(itemId, file.id, expires)
    const params = new URLSearchParams({ itemId, fileId: file.id, expires, grant })
    const url = 'https://api.hanasand.com/api/prompt/file?' + params
    return { id: file.id, name: file.name, type: file.type, size: file.size, url }
}

function authorized(request: Request) {
    const bearer = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)
    return verifyWorkerToken(bearer?.[1] || null)
}

export async function GET(request: Request) {
    if (!authorized(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 })
    const state = await readPromptPortalState()
    const first = state.items.filter(item => item.status === 'queued').sort(comparePromptItems)[0]
    if (!first) return Response.json({ ok: true, readOnly: false, item: null })
    const { threadId, ownerId } = first
    const sources = new Map(state.items.filter(i => i.ownerId === ownerId && i.threadId === threadId).map(i => [i.id, i]))
    const context = resolveFiles(first, sources)
    const files = first.files.map(file => attachment(first.id, file))
    first.status = 'running'
    first.startedAt = new Date().toISOString()
    await writePromptPortalState(state)
    return Response.json({
        ok: true, readOnly: false, threadId, item: { ...first, context, files },
        instructions: 'Use item.context as the full prior conversation history. Do not combine different threads or answer in Codex chat.',
    })
}

function resolveFiles(first: PromptPortalItem, sources: Map<string, PromptPortalItem>) {
    return first.context?.map(message => ({
        ...message,
        files: message.files?.flatMap(({ itemId, fileId }) => {
            const file = sources.get(itemId)?.files.find(f => f.id === fileId)
            return file ? [attachment(itemId, file)] : []
        }),
    })) || []
}

export async function POST(request: Request) {
    if (!authorized(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 })
    const body = await request.json().catch(() => null)
    if (body?.action !== 'complete' || !/^chatgpt-[a-z0-9-]{1,100}$/i.test(body.threadId)) {
        return Response.json({ error: 'Invalid completion.' }, { status: 400 })
    }
    const state = await readPromptPortalState()
    const item = state.items.find(i => i.id === body.id)
    if (!item) return Response.json({ error: 'Prompt item not found.' }, { status: 404 })
    if (item.threadId !== body.threadId || item.status !== 'running') {
        return Response.json({ error: 'Prompt is not running in this thread.' }, { status: 409 })
    }
    item.status = body.status === 'error' ? 'error' : 'done'
    item.completedAt = new Date().toISOString()
    item.result = String(body.result || '').slice(0, 20000)
    await writePromptPortalState(state)
    return Response.json({ ok: true, readOnly: false, item })
}
