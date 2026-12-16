import type { PromptPortalItem } from '@/utils/promptPortal/store'
import { stripToolTags } from './toolTags'

export function createFileList(files: File[]) {
    if (typeof DataTransfer === 'undefined') return null
    try {
        const transfer = new DataTransfer()
        files.forEach(file => transfer.items.add(file))
        return transfer.files.length ? transfer.files : null
    } catch {
        return null
    }
}

export function portalMessages(item: PromptPortalItem): AIConversationMessage[] {
    const completedAt = item.completedAt || new Date().toISOString()
    const elapsedMs = Date.parse(completedAt) - Date.parse(item.startedAt || item.createdAt)
    const elapsed = Math.max(0, Math.floor(elapsedMs / 1000))
    const duration = elapsed < 60 ? `${elapsed}s` : `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`
    const metadata = { promptPortalId: item.id, promptPortalStatus: item.status, threadId: item.threadId, priority: item.priority,
        statusText: item.status === 'running' ? `Working · ${duration}`
            : item.status === 'queued' ? item.priority === 'now' ? 'Up next' : 'In line'
                : item.status === 'done' ? `Finished · ${duration}` : `Could not complete · ${duration}` }
    const assistantContent = item.status === 'running' ? 'Working on it…'
        : item.status === 'queued' ? item.priority === 'now' ? 'Up next.' : 'In the queue.'
            : item.result
                ? stripToolTags(item.result).trim() || 'Requested a Hanasand tool.'
                : item.status === 'error' ? 'The request could not be completed.' : ''
    return [
        {
            id: `${item.id}-request`, role: 'user', content: item.prompt,
            createdAt: item.createdAt, metadata: { ...metadata, files: item.files },
        },
        {
            id: `${item.id}-response`, role: 'assistant', content: assistantContent,
            createdAt: item.completedAt || item.startedAt || item.createdAt,
            modelName: 'ChatGPT', pending: item.status === 'running',
            error: item.status === 'error', metadata,
        },
    ]
}
