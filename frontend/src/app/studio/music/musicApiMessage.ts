export function readApiMessage(value: unknown, fallback: string): string {
    if (typeof value === 'string' && value.trim()) return value
    if (value && typeof value === 'object') {
        const message = (value as Record<string, unknown>).message
        if (typeof message === 'string' && message.trim()) return message
    }
    return fallback
}
