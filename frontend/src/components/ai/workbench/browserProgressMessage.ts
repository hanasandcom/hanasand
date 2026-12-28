import { browserHostForUrl, isBrowserFrame } from './assistantToolMessages'

export function browserProgressMessage(message: AIConversationMessage, event: Record<string, unknown>, startedAt: number,
    firstInteractiveMs?: number) {
    const eventUrl = typeof event.url === 'string' ? event.url
        : typeof event.target === 'string' ? event.target : undefined
    const host = eventUrl ? browserHostForUrl(eventUrl) : undefined
    const frame = isBrowserFrame(event.screenshot) ? event.screenshot : undefined
    const first = firstInteractiveMs ?? (frame ? Date.now() - startedAt : undefined)
    return {
        firstInteractiveMs: first,
        message: {
            ...message,
            content: `Browsing ${host || 'page'}…`,
            metadata: {
                ...message.metadata,
                ...(eventUrl ? { browserUrl: eventUrl } : {}),
                ...(typeof event.title === 'string' ? { browserTitle: event.title } : {}),
                ...(frame ? { browserFrame: frame } : {}),
                ...(first !== undefined ? { browserFirstInteractiveMs: first } : {}),
            },
        },
    }
}
