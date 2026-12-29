import { namedSources } from './attachmentSelection'
import config from '@/config'
import { getCookie } from 'hanasand/cookies'

type AttachmentRecord = { id?: unknown, name?: unknown, type?: unknown, size?: unknown }
type MessageRecord = { role?: unknown, metadata?: { agentThread?: unknown, files?: unknown } }

const cache = new Map<string, Promise<File | null>>()
const MAX_FILES = 24
const MAX_BYTES = 64 * 1024 * 1024

async function load(id: string, name: string, type: string, signal?: AbortSignal) {
    const cached = cache.get(id)
    if (cached) return cached
    const token = getCookie('access_token')
    const userId = getCookie('id')
    if (!token || !userId) return null
    const pending = fetch(`${config.url.cdn}/files/${encodeURIComponent(id)}`, {
        headers: { Authorization: `Bearer ${token}`, id: String(userId) },
        credentials: 'include', cache: 'no-store', signal,
    }).then(async response => {
        if (!response.ok) return null
        const file = new File([await response.blob()], name, { type: type || 'application/octet-stream' })
        Object.defineProperty(file, 'attachmentId', { value: id, configurable: true })
        return file
    }).catch(() => null)
    cache.set(id, pending)
    if (cache.size > 48) cache.delete(cache.keys().next().value as string)
    const file = await pending
    if (!file && cache.get(id) === pending) cache.delete(id)
    return file
}

/** Reload previously shared files from the private CDN for a follow-up turn. */
export async function previousConversationFiles(messages: AIConversationMessage[], thread?: string, query = '',
    signal?: AbortSignal) {
    const ordered = namedSources(previousAttachmentRecords(messages, thread), query)
    const files: Array<File | null> = []
    for (let start = 0; start < ordered.length; start += 3) {
        signal?.throwIfAborted()
        files.push(...await Promise.all(ordered.slice(start, start + 3).map(item => load(item.id, item.name, item.type, signal))))
        signal?.throwIfAborted()
    }
    return files.filter((file): file is File => typeof File !== 'undefined' && file instanceof File)
}

export function previousAttachmentRecords(messages: AIConversationMessage[], thread?: string) {
    const records: Array<{ id: string, name: string, type: string, size: number }> = []
    const seen = new Set<string>()
    for (const message of messages as MessageRecord[]) {
        if (message.role !== 'user') continue
        if (thread !== undefined && message.metadata?.agentThread !== thread) continue
        if (thread === undefined && message.metadata?.agentThread !== undefined) continue
        if (!Array.isArray(message.metadata?.files)) continue
        for (const raw of message.metadata.files) {
            if (!raw || typeof raw !== 'object') continue
            const item = raw as AttachmentRecord
            if (typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue
            const size = typeof item.size === 'number' && Number.isFinite(item.size) ? item.size : 0
            records.push({
                id: item.id,
                name: typeof item.name === 'string' ? item.name : 'Attachment',
                type: typeof item.type === 'string' ? item.type : 'application/octet-stream',
                size,
            })
            seen.add(item.id)
        }
    }
    const selected: typeof records = []
    let bytes = 0
    for (const record of records.reverse()) {
        if (selected.length >= MAX_FILES || record.size > MAX_BYTES || bytes + record.size > MAX_BYTES) continue
        selected.push(record)
        bytes += record.size
    }
    return selected.reverse()
}
