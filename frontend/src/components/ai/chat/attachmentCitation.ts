export type AttachmentReference = { id: string, page?: number, time?: number, path?: string }

export function attachmentReferenceUrl(reference: AttachmentReference) {
    const query = new URLSearchParams()
    if (reference.page) query.set('page', String(reference.page))
    if (reference.time !== undefined) query.set('time', String(reference.time))
    if (reference.path) query.set('path', reference.path)
    const suffix = query.size ? `?${query}` : ''
    return `hanasand-attachment:/${encodeURIComponent(reference.id)}${suffix}`
}

export function parseAttachmentReference(href: string): AttachmentReference | null {
    const match = /^hanasand-attachment:\/([^?#]+)(?:\?([^#]*))?$/.exec(href)
    if (!match) return null
    try {
        const query = new URLSearchParams(match[2] || '')
        const page = Number(query.get('page'))
        const time = Number(query.get('time'))
        return {
            id: decodeURIComponent(match[1]),
            ...(Number.isInteger(page) && page > 0 ? { page } : {}),
            ...(Number.isFinite(time) && query.has('time') && time >= 0 ? { time } : {}),
            ...(query.get('path') ? { path: query.get('path')! } : {}),
        }
    } catch { return null }
}
