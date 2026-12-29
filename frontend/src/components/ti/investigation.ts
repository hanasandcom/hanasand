// Carry just the public indicator. Report paths, credentials and access tokens stay on the source page.
export function investigationDomain(value: unknown) {
    if (typeof value !== 'string' || value.length > 253) return ''
    const host = value.trim().toLowerCase()
    const labels = host.split('.')
    if (labels.length < 2 || !/^[a-z]{2,63}$/.test(labels.at(-1) || '')) return ''
    if (/(^|\.)(localhost|local|internal|lan|home|onion)$/.test(host)) return ''
    return labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ? host : ''
}

export function reportDomain(target: string) {
    try {
        const url = new URL(target)
        return /^https?:$/.test(url.protocol) && !url.username && !url.password ? investigationDomain(url.hostname) : ''
    } catch {
        return investigationDomain(target)
    }
}

export function investigationTerm(value: unknown) {
    if (typeof value !== 'string') return ''
    const term = value.trim()
    return term.length <= 120 && /^[\p{L}\p{N}][\p{L}\p{N} ._&'()-]*$/u.test(term) ? term : ''
}
