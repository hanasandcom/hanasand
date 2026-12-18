import { validPreview } from './imagePreview'
type Slot = { id: string, name: string, type: string } | null
type Batch = { conversationId: string, messageId: string, expires: number, files: Slot[], previews?: string[] }
export type ImageBatches = Batch[]

// These rows are display-only. Never persist them or send them as model context.
export function applyImageEvent(batches: ImageBatches, event: GptSocketMessage, now = Date.now()) {
    const id = event.type === 'prompt_started' ? event.userMessage?.id : event.messageId
    const { conversationId, count, index, file } = event
    if (!conversationId || typeof id !== 'string' || !id || id.length > 160) return batches
    const batch = batches.find(item => item.messageId === id && item.conversationId === conversationId)
    if (event.type === 'prompt_started' || (event.type === 'image_slots' && count === 0)) {
        return batch ? batches.filter(item => item !== batch) : batches
    }
    if (event.type === 'image_slots' && typeof count === 'number' && Number.isInteger(count) && count > 0 && count <= 25) {
        if (batch) return batches
        const files: Slot[] = Array(count).fill(null)
        return [...batches.slice(-49), { conversationId, messageId: id, expires: now + 120000, files }]
    }
    if (!batch || typeof index !== 'number' || !Number.isInteger(index) || index < 0 || index >= batch.files.length) return batches
    if (event.type === 'image_preview' && validPreview(event.preview)) {
        const previews = batch.previews?.slice() || []
        previews[index] = event.preview
        return batches.map(item => item === batch ? { ...batch, previews } : item)
    }
    if (event.type !== 'image_ready' || !file || typeof file.id !== 'string' || !file.id || file.id.length > 160
        || typeof file.name !== 'string' || typeof file.type !== 'string' || !file.type.startsWith('image/')) return batches
    const files = batch.files.slice()
    files[index] = { id: file.id, name: file.name.slice(0, 180), type: file.type.slice(0, 120) }
    return batches.map(item => item === batch ? { ...batch, files } : item)
}

export function withImageSlots(conversation: AIConversation | null, batches: ImageBatches) {
    if (!conversation || !batches.length) return conversation
    const rows = batches.filter(batch => batch.conversationId === conversation.id
        && !conversation.messages.some(message => message.id === batch.messageId))
        .map(batch => ({
            id: batch.messageId, role: 'user' as const, content: '',
            createdAt: new Date(batch.expires - 120000).toISOString(),
            metadata: { files: batch.files.map((file, index) => ({
                ...(file || { uploading: true }), ...(batch.previews?.[index] ? { preview: batch.previews[index] } : {}),
            })) },
        }))
    return rows.length ? { ...conversation, messages: [...conversation.messages, ...rows] } : conversation
}
