export function parseBrowserTaskEvent(rawEvent: string) {
    let name = ''
    const dataLines: string[] = []
    for (const line of rawEvent.split('\n')) {
        if (!line || line.startsWith(':')) continue
        const separator = line.indexOf(':')
        const field = separator < 0 ? line : line.slice(0, separator)
        const value = separator < 0 ? '' : line.slice(separator + 1).replace(/^ /, '')
        if (field === 'event') name = value.trim()
        if (field === 'data') dataLines.push(value)
    }
    if (!name || !dataLines.length) return null
    try {
        return { name, data: JSON.parse(dataLines.join('\n')) as Record<string, unknown> }
    } catch {
        return null
    }
}
