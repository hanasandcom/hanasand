import { toConversationPayload } from './conversationModel'

export function conversationPatch(id: string, patch: Partial<AIConversation>) {
    // Omitted fields must stay absent. The API treats explicit nulls as clears.
    const payload = toConversationPayload(patch)
    return { ...Object.fromEntries(Object.entries(payload).filter(([key]) => Object.hasOwn(patch, key))), id }
}

function timestamp(value: unknown): value is string {
    return typeof value === 'string' && Number.isFinite(Date.parse(value))
}

export function applyConversationUpdate(rows: AIConversation[], event: GptSocketMessage) {
    if (event.type !== 'conversation_updated' || !event.conversationId || !timestamp(event.updatedAt)
        || typeof event.title !== 'string' || !event.title.trim()
        || typeof event.pinned !== 'boolean' || typeof event.archived !== 'boolean') return rows

    const index = rows.findIndex(row => row.id === event.conversationId)
    if (index < 0) return rows
    const row = rows[index]
    if (Date.parse(event.updatedAt) < Date.parse(row.updatedAt)) return rows

    const sidebarPinnedAt = event.pinned
        ? timestamp(event.sidebarPinnedAt) ? event.sidebarPinnedAt : event.updatedAt
        : null
    const archivedAt = event.archived
        ? timestamp(event.archivedAt) ? event.archivedAt : event.updatedAt
        : null
    const title = event.title.trim()
    if (row.title === title && row.updatedAt === event.updatedAt && (row.archivedAt ?? null) === archivedAt
        && (row.workspaceMeta.sidebarPinnedAt ?? null) === sidebarPinnedAt) return rows

    const next = rows.slice()
    next[index] = {
        ...row, title, archivedAt, updatedAt: event.updatedAt,
        workspaceMeta: { ...row.workspaceMeta, sidebarPinnedAt },
    }
    return next
}
