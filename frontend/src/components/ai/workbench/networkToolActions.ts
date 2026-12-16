import { aiClientRequest } from '@/utils/ai/client'
import { getOrCreateBrowserClientId } from '@/app/sandbox/_browser/browser/browserClientId'
import type { AiToolCall } from './aiToolTypes'
import { parseBrowserTaskEvent } from './parseBrowserTaskEvent'

export async function runNetworkTool(
    toolCall: AiToolCall,
    conversationId: string,
    onProgress?: (event: Record<string, unknown>) => void
) {
    if (toolCall.action === 'list_my_chats' || toolCall.action === 'search_my_chats') {
        const query = toolCall.action === 'search_my_chats' ? String(toolCall.query || '').trim() : ''
        if (toolCall.action === 'search_my_chats' && !query) {
            return { ok: false, message: 'Tool failed: search_my_chats requires a query.' }
        }
        const params = new URLSearchParams({ limit: String(boundedChatCount(toolCall.limit)) })
        if (query) params.set('q', query.slice(0, 200))
        const response = await aiClientRequest(`/ai/conversations/search?${params.toString()}`, { cache: 'no-store' })
        const payload = await response.json().catch(() => null) as {
            conversations?: Array<{ id?: string, title?: string, updatedAt?: string, excerpt?: string }>
            error?: string
        } | null
        if (!response.ok) return { ok: false, message: `Could not search your chats: ${payload?.error || response.statusText}` }
        const rows = Array.isArray(payload?.conversations) ? payload.conversations : []
        return {
            ok: true,
            message: rows.length
                ? rows.map((chat) => [
                    `Chat ID: ${chat.id || ''}`,
                    `Title: ${(chat.title || 'New chat').slice(0, 160)}`,
                    `Updated: ${chat.updatedAt || 'unknown'}`,
                    chat.excerpt ? `Excerpt: ${chat.excerpt.slice(0, 400)}` : '',
                ].filter(Boolean).join('\n')).join('\n\n')
                : query ? 'No matching chats found.' : 'No chats found.',
        }
    }
    if (toolCall.action === 'read_my_chat') {
        const conversationId = String(toolCall.conversationId || '').trim()
        if (!conversationId) {
            return { ok: false, message: 'Tool failed: read_my_chat requires an explicit conversationId.' }
        }
        const response = await aiClientRequest(
            `/ai/conversations/${encodeURIComponent(conversationId)}/context`,
            { cache: 'no-store' }
        )
        const payload = await response.json().catch(() => null) as {
            conversation?: { id?: string, title?: string, updatedAt?: string }
            messages?: Array<{ role?: string, content?: string }>
            error?: string
        } | null
        if (!response.ok || !payload?.conversation) {
            return { ok: false, message: `Could not open that chat: ${payload?.error || response.statusText}` }
        }
        const messages = Array.isArray(payload.messages) ? payload.messages.slice(-30) : []
        const transcript = messages.map((message) => {
            const role = message.role === 'user' ? 'User' : 'Assistant'
            return `${role}: ${String(message.content || '').slice(0, 2500)}`
        }).join('\n\n')
        const chatHeader = [
            `Chat ID: ${payload.conversation.id || conversationId}`,
            `Title: ${payload.conversation.title || 'New chat'}`,
            `Updated: ${payload.conversation.updatedAt || 'unknown'}`,
        ].join('\n')
        return {
            ok: true,
            message: `${chatHeader}\n\n${transcript}`,
        }
    }
    if (toolCall.action === 'http_request' && toolCall.url) {
        const response = await aiClientRequest('/tools/http/request', {
            method: 'POST',
            body: JSON.stringify({
                url: toolCall.url,
                method: toolCall.method || 'GET',
                headers: toolCall.headers || {},
                body: toolCall.body,
            }),
        })
        const body = await response.text()
        return {
            ok: response.ok,
            message: `HTTP ${toolCall.method || 'GET'} ${toolCall.url}\nStatus: ${response.status}\n\n${body.slice(0, 12000)}`,
        }
    }
    if (toolCall.action !== 'browser_task' || !toolCall.url) return null
    const response = await aiClientRequest('/tools/browser/task', {
        method: 'POST',
        headers: {
            Accept: 'text/event-stream',
            'X-Hanasand-Browser-Client-Id': getOrCreateBrowserClientId(),
            'X-Hanasand-Browser-Chat-Id': conversationId,
        },
        signal: AbortSignal.timeout(36_000),
        body: JSON.stringify({
            url: toolCall.url,
            conversationId,
            browserClientId: getOrCreateBrowserClientId(),
            timeoutMs: toolCall.timeoutMs,
            captureScreenshot: toolCall.captureScreenshot,
            actions: toolCall.actions,
        }),
    })
    if (response.headers.get('content-type')?.includes('text/event-stream')) {
        const reader = response.body?.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let payload: Record<string, unknown> | null = null
        while (reader) {
            const { value, done } = await reader.read()
            buffer += done ? decoder.decode() : decoder.decode(value, { stream: true })
            buffer = buffer.replace(/\r\n/g, '\n')
            const events = buffer.split('\n\n')
            buffer = events.pop() || ''
            for (const rawEvent of events) {
                const parsed = parseBrowserTaskEvent(rawEvent)
                if (!parsed) continue
                if (parsed.name === 'progress' || parsed.name === 'snapshot') onProgress?.(parsed.data)
                if (parsed.name === 'complete' || parsed.name === 'error') payload = parsed.data
            }
            if (done) break
        }
        if (buffer.trim()) {
            const parsed = parseBrowserTaskEvent(buffer)
            if (parsed?.name === 'complete' || parsed?.name === 'error') payload = parsed.data
        }
        if (!payload) throw new Error('Browser task stream ended before a result arrived.')
        const result = formatBrowserTaskResult(payload, toolCall.url)
        return { ...result, ok: response.ok && result.ok }
    }
    const payload = await response.json().catch(() => null) as {
        ok?: boolean
        url?: string
        title?: string
        textExcerpt?: string
        structure?: {
            headings?: string[]
            links?: { text?: string, href?: string }[]
            buttons?: string[]
            inputs?: string[]
            forms?: string[]
            hasViewportMeta?: boolean
        }
        screenshotPath?: string | null
        consoleMessages?: string[]
        pageErrors?: string[]
        error?: string
        screenshotAvailable?: boolean
        downloadedFiles?: Array<{ fileName?: string, textContent?: string }>
    } | null
    if (!response.ok) {
        return { ok: false, message: payload?.error || `Browser task failed (${response.status}).` }
    }
    const result = formatBrowserTaskResult(payload, toolCall.url)
    return result
}

function boundedChatCount(value?: number) {
    return Number.isFinite(value) ? Math.min(10, Math.max(1, Math.floor(value as number))) : 10
}

function formatBrowserTaskResult(payload: Record<string, unknown> | null, requestedUrl?: string) {
    const consoleMessages = Array.isArray(payload?.consoleMessages) ? payload.consoleMessages as string[] : []
    const pageErrors = Array.isArray(payload?.pageErrors) ? payload.pageErrors as string[] : []
    const structure = payload?.structure && typeof payload.structure === 'object' ? payload.structure as { headings?: string[], links?: { text?: string, href?: string }[], buttons?: string[], inputs?: string[], forms?: string[], hasViewportMeta?: boolean } : {}
    const downloadedFiles = Array.isArray(payload?.downloadedFiles)
        ? (payload.downloadedFiles as Array<{ fileName?: unknown, textContent?: unknown }>).filter((file) => (
            typeof file.fileName === 'string' && typeof file.textContent === 'string'
        ))
        : []
    const message = [
        `Tool browser_task executed for URL: ${payload?.url || requestedUrl || ''}`,
        `Title: ${payload?.title || '<none>'}`,
        `Screenshot: ${payload?.screenshotAvailable ? 'captured in live preview' : payload?.screenshotPath || '<none>'}`,
        `Viewport meta: ${structure.hasViewportMeta ? 'present' : 'missing/unknown'}`,
        '', 'Headings:', formatStringList(structure.headings), '', 'Links:', formatLinkList(structure.links),
        '', 'Buttons:', formatStringList(structure.buttons), '', 'Inputs/forms:',
        formatStringList([...(structure.inputs || []), ...(structure.forms || [])]), '', 'Page errors:',
        pageErrors.length ? pageErrors.join('\n') : '<none>', '', 'Console:',
        consoleMessages.length ? consoleMessages.join('\n') : '<none>', '', 'Text excerpt:',
        typeof payload?.textExcerpt === 'string' ? payload.textExcerpt : typeof payload?.error === 'string' ? payload.error : '<none>',
        ...(downloadedFiles.length ? ['', 'Downloaded text files:', ...downloadedFiles.map((file) => (
            `--- ${String(file.fileName).slice(0, 200)} ---\n${String(file.textContent).slice(0, 64_000)}`
        ))] : []),
    ].join('\n')
    return { ok: payload?.ok !== false, message }
}

function formatStringList(items: string[] | undefined) {
    const visible = (items || []).map((item) => item.trim()).filter(Boolean).slice(0, 12)
    return visible.length ? visible.map((item) => `- ${item}`).join('\n') : '<none>'
}

function formatLinkList(items: { text?: string, href?: string }[] | undefined) {
    const visible = (items || []).filter((item) => item.text || item.href).slice(0, 12)
        .map((item) => `- ${[item.text, item.href].filter(Boolean).join(' -> ')}`)
    return visible.length ? visible.join('\n') : '<none>'
}
