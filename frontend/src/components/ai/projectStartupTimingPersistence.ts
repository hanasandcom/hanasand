import type { ProjectStartupTiming } from '@/components/vms/consoleStartupTiming'

export function persistProjectStartupTiming(
    conversation: AIConversation | null,
    messageId: string,
    timing: ProjectStartupTiming,
    updateLocalConversation: (id: string, patch: Partial<AIConversation>) => void,
    persistMessage: (id: string, message: AIConversationMessage) => Promise<void>
) {
    const previous = conversation?.messages.find(item => item.id === messageId)
    if (!conversation || !previous) return
    const oldTiming = (previous.metadata?.projectStartupTiming || {}) as Record<string, unknown>
    const nextTiming = { ...oldTiming, ...timing }
    if (JSON.stringify(oldTiming) === JSON.stringify(nextTiming)) return
    const updated = { ...previous, metadata: { ...previous.metadata, projectStartupTiming: nextTiming } }
    updateLocalConversation(conversation.id, {
        messages: conversation.messages.map(item => item.id === messageId ? updated : item),
    })
    void persistMessage(conversation.id, updated)
}
