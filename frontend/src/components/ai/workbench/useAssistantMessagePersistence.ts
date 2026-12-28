import { completeGuestTurn } from './conversationDraftStorage'
import { useCallback, useRef } from 'react'
import { stripToolTags } from './toolTags'
import { findLatestAssistantIndex, updateConversationState } from './conversationModel'
import type { WorkbenchState } from './useWorkbenchState'

export function useAssistantMessagePersistence(
    state: WorkbenchState,
    persistMessage: (conversationId: string, message: AIConversationMessage) => Promise<void>
) {
    const {
        isAuthenticated, pendingConversationDraftRef, setPendingConversationDraft,
        conversationsRef, setConversations, drainQueuedPromptsRef, setStatusNotice, originatingTurnIdsRef,
    } = state
    const checkpoints = useRef(new Map<string, number>())
    return useCallback(async (message: GptSocketMessage) => {
        if (message.type !== 'prompt_complete' && message.type !== 'prompt_error' && message.type !== 'prompt_tool') return
        if (!message.conversationId) return
        const conversation = conversationsRef.current.find((entry) => entry.id === message.conversationId)
        if (!conversation) return
        const eventMessageId = message.assistantMessageId || message.turnId
        const messageIndex = eventMessageId
            ? conversation.messages.findIndex((entry) => entry.role === 'assistant' && entry.id === eventMessageId)
            : findLatestAssistantIndex(conversation.messages)
        const lastMessage = conversation.messages[messageIndex]
        if (!lastMessage || lastMessage.metadata?.stopped ||
            (lastMessage.metadata?.retryId && lastMessage.metadata.retryId !== message.requestId)) return
        if (message.type === 'prompt_tool') {
            const now = Date.now()
            if (now - (checkpoints.current.get(lastMessage.id) || 0) < 5000) return
            checkpoints.current.set(lastMessage.id, now)
            await persistMessage(message.conversationId, lastMessage)
            return
        }
        checkpoints.current.delete(lastMessage.id)
        const rawContent = message.type === 'prompt_complete'
            ? (message.content || lastMessage.content)
            : (message.error || lastMessage.content || 'The model failed to answer this prompt.')
        const visibleContent = message.type === 'prompt_complete'
            ? stripToolTags(rawContent).trim()
            : rawContent
        const assistantMessage: AIConversationMessage = {
            ...lastMessage,
            content: visibleContent,
            pending: false,
            error: message.type === 'prompt_error',
            modelName: message.clientName || lastMessage.modelName || conversation.activeModel,
            metadata: {
                ...(lastMessage.metadata || {}),
                artifacts: message.artifacts || (lastMessage.metadata?.artifacts as AIArtifact[] | undefined) || [],
            },
        }
        updateConversationState(conversationsRef, setConversations, (prev) => prev.map((entry) => {
            if (entry.id !== message.conversationId) return entry
            const messages = [...entry.messages]
            const index = messages.findIndex((item) => item.id === assistantMessage.id)
            if (index >= 0) messages[index] = assistantMessage
            return { ...entry, updatedAt: new Date().toISOString(), messages }
        }))
        if (!isAuthenticated) {
            const draft = completeGuestTurn(pendingConversationDraftRef.current, conversation.id, assistantMessage)
            if (draft) setPendingConversationDraft(draft)
        }
        if (originatingTurnIdsRef.current.delete(assistantMessage.id)) {
            drainQueuedPromptsRef.current(conversation.id)
        }
        void persistMessage(message.conversationId, assistantMessage).catch(() => {
            setStatusNotice('Chat history is syncing slowly. The live response is still available.')
        })
    }, [
        conversationsRef, drainQueuedPromptsRef, originatingTurnIdsRef,
        persistMessage, setConversations, setStatusNotice, isAuthenticated, pendingConversationDraftRef, setPendingConversationDraft,
    ])
}
