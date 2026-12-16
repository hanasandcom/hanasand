import { aiClientRequest } from '@/utils/ai/client'
import type { AiToolCall } from './aiToolTypes'

export async function runCoreMemoryTool(toolCall: AiToolCall) {
    if (toolCall.action === 'list_my_memory') {
        const query = new URLSearchParams({ mode: 'list' })
        if (toolCall.query) query.set('query', toolCall.query.slice(0, 200))
        if (Number.isInteger(toolCall.memoryOffset) && (toolCall.memoryOffset || 0) > 0) {
            query.set('offset', String(toolCall.memoryOffset))
        }
        const response = await aiClientRequest(`/ai/core-memory?${query}`, { cache: 'no-store' }).catch(() => null)
        const payload = await response?.json().catch(() => null)
        if (!response?.ok) return { ok: false, message: payload?.error || 'Could not read personal memory.' }
        const items = Array.isArray(payload?.items) ? payload.items : []
        const text = items.length
            ? items.map((item: { id: string, content: string, truncated?: boolean }) => (
                `- [${item.id}] ${item.content}${item.truncated ? ' (excerpt; use a narrower query to inspect relevant details)' : ''}`
            )).join('\n')
            : 'No saved personal memories.'
        const more = payload.nextOffset < payload.count ? `\nMore memories start at offset ${payload.nextOffset}.` : ''
        return { ok: true, message: `${text}\nMemory usage: ${payload.usedBytes} bytes of ${payload.maxBytes} bytes.${more}` }
    }

    if (toolCall.action === 'remember_user_fact') {
        const content = typeof toolCall.memoryContent === 'string' ? toolCall.memoryContent.trim() : ''
        if (!content) return { ok: false, message: 'Memory text is required.' }
        const response = await aiClientRequest('/ai/core-memory', {
            method: 'POST',
            body: JSON.stringify({ action: 'save', content }),
        }).catch(() => null)
        const payload = await response?.json().catch(() => null)
        if (!response?.ok) return { ok: false, message: payload?.error || 'Could not save personal memory.' }
        return { ok: true, message: 'Saved to your personal memory.',
            memoryChange: { action: 'remember' as const, label: memoryLabel(content) } }
    }

    if (toolCall.action === 'forget_user_fact') {
        const memoryId = typeof toolCall.memoryId === 'string' ? toolCall.memoryId : ''
        const response = await aiClientRequest('/ai/core-memory', {
            method: 'POST',
            body: JSON.stringify({ action: 'delete', memoryId }),
        }).catch(() => null)
        const payload = await response?.json().catch(() => null)
        if (!response?.ok) return { ok: false, message: payload?.error || 'Could not remove personal memory.' }
        return {
            ok: true,
            message: payload.deleted ? 'Removed that item from your personal memory.' : 'That memory item was not found.',
            ...(payload.deleted ? { memoryChange: {
                action: 'forget' as const,
                label: memoryLabel(payload.deletedContent || toolCall.memoryContent || ''),
            } } : {}),
        }
    }

    return null
}

function memoryLabel(content: string) {
    const normalized = content.toLowerCase()
    if (/\b(age|years old|birthday|født)\b/.test(normalized)) return 'your age'
    if (/\b(live|lives|home|located|reside|address|where .* from|bor|hjem)\b/.test(normalized)) return 'where you live'
    if (/\b(work|job|occupation|role|developer|founder|arbeid|jobb)\b/.test(normalized)) return 'your work'
    if (/\b(device|phone|computer|laptop|telefon|datamaskin)\b/.test(normalized)) return 'your devices'
    return 'your preferences'
}

export async function fetchCoreMemoryContext(query: string) {
    const params = new URLSearchParams({ query: query.slice(0, 200), mode: 'context' })
    try {
        const response = await aiClientRequest(`/ai/core-memory?${params}`, { cache: 'no-store' })
        if (!response.ok) return []
        const payload = await response.json()
        return Array.isArray(payload.items)
            ? payload.items.filter((item: unknown): item is { id: string, content: string } => (
                Boolean(item) && typeof item === 'object'
                && typeof (item as { id?: unknown }).id === 'string'
                && typeof (item as { content?: unknown }).content === 'string'
            )).map((item: { id: string, content: string }) => ({ id: item.id, content: item.content }))
            : []
    } catch {
        return []
    }
}
