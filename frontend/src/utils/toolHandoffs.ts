export function containerLink(service: string) {
    return '/system/containers?' + new URLSearchParams({ container: service }) + '#system-container-details'
}

export function serviceLogsLink(service: string) {
    return '/logs/search?' + new URLSearchParams({ service, hours: '1' })
}

export function checkLogsLink(target: string) {
    try {
        const url = new URL(target)
        if (!['http:', 'https:'].includes(url.protocol)) return null
        return '/logs/search?' + new URLSearchParams({ search: url.hostname, hours: '24' })
    } catch {
        return null
    }
}

export function selectContainer<T extends { id: string, name: string }>(containers: T[], selectedId: string, requested: string | null) {
    if (selectedId) return containers.find(container => container.id === selectedId) ?? null
    if (requested) return containers.find(container => container.name === requested) ?? null
    return containers[0] ?? null
}

export function previewEndpoint(alias?: string) {
    return alias && /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(alias)
        ? `https://${alias}.hanasand.com/` : ''
}
