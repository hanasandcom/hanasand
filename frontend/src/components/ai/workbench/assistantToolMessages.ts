export function isCoreMemoryAction(action: string) {
    return ['list_my_memory', 'remember_user_fact', 'forget_user_fact'].includes(action)
}

export function browserHostForUrl(url: string) {
    try { return new URL(url).hostname } catch { return url }
}

export function isBrowserFrame(value: unknown): value is { encoding: 'jpeg'; image: string; width: number; height: number } {
    if (!value || typeof value !== 'object') return false
    const frame = value as Record<string, unknown>
    return frame.encoding === 'jpeg' && typeof frame.image === 'string'
        && frame.image.length <= 1_500_000 && typeof frame.width === 'number' && typeof frame.height === 'number'
}

export function withoutTransientBrowserFrame(message: AIConversationMessage): AIConversationMessage {
    if (!message.metadata?.browserFrame) return message
    const metadata = { ...message.metadata }
    delete metadata.browserFrame
    return { ...message, metadata }
}
