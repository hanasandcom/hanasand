import { aiClientRequest } from '@/utils/ai/client'
import type { AiToolCall } from './aiToolTypes'

export async function runNetworkTool(toolCall: AiToolCall, onProgress?: (event: Record<string, unknown>) => void) {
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
        headers: { Accept: 'text/event-stream' },
        body: JSON.stringify({
            url: toolCall.url,
            timeoutMs: toolCall.timeoutMs,
            captureScreenshot: toolCall.captureScreenshot,
        }),
    })
    if (response.headers.get('content-type')?.includes('text/event-stream')) {
        const reader = response.body?.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let payload: Record<string, unknown> | null = null
        while (reader) {
            const { value, done } = await reader.read()
            if (done) break
            buffer += decoder.decode(value, { stream: true })
            const events = buffer.split('\n\n')
            buffer = events.pop() || ''
            for (const rawEvent of events) {
                const eventName = rawEvent.match(/^event: (.+)$/m)?.[1]
                const dataLine = rawEvent.match(/^data: (.+)$/m)?.[1]
                if (!dataLine) continue
                const data = JSON.parse(dataLine) as Record<string, unknown>
                if (eventName === 'progress' || eventName === 'snapshot') onProgress?.(data)
                if (eventName === 'complete' || eventName === 'error') payload = data
            }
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
    } | null
    const result = formatBrowserTaskResult(payload, toolCall.url)
    return { ...result, ok: response.ok && result.ok }
}

function formatBrowserTaskResult(payload: Record<string, unknown> | null, requestedUrl?: string) {
    const consoleMessages = Array.isArray(payload?.consoleMessages) ? payload.consoleMessages as string[] : []
    const pageErrors = Array.isArray(payload?.pageErrors) ? payload.pageErrors as string[] : []
    const structure = payload?.structure && typeof payload.structure === 'object' ? payload.structure as { headings?: string[], links?: { text?: string, href?: string }[], buttons?: string[], inputs?: string[], forms?: string[], hasViewportMeta?: boolean } : {}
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
    ].join('\n')
    return {
        ok: payload?.ok !== false,
        message,
        artifacts: [{
            kind: 'link',
            title: typeof payload?.title === 'string' ? payload.title : 'Browser target',
            url: typeof payload?.url === 'string' ? payload.url : requestedUrl,
            content: typeof payload?.textExcerpt === 'string' ? payload.textExcerpt : null,
        }] satisfies AIArtifact[],
    }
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
