import { starterRequest } from './starterRequest'
import { completeGuestTurn } from './conversationDraftStorage'
import { useCallback, useRef } from 'react'
import { parseToolCalls, stripToolTags } from './toolTags'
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
    const { executeAssistantToolsRef, activeConversationIdRef } = state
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
            const prompt = conversation.messages.slice(0, messageIndex).findLast(m => m.role === 'user')?.content ?? ''
            const calls = parseToolCalls(rawContent)
            const create = calls.find(call => call.action === 'create_project')
            const request = prompt.trim().replace(/^(?:(?:please|pls|can you|can u|could you)\s+)*/i, '')
            const intent = /^(create|make|start|build|scaffold|generate)\b.{0,80}\b(project|app|website|site)\b/i
            const requested = intent.test(request)
                && !/\b(how|explain|never|don't|do not|without|instead of)\b/i.test(prompt)
            if (message.type === 'prompt_complete' && create && requested && isAuthenticated
                && activeConversationIdRef.current === conversation.id) {
                // Dispatch only this project, once, from the originating tab. Ignore unrelated model actions.
                const action = starterRequest(prompt)
                    ? { action: 'create_project', projectName: 'sandbox-' + crypto.randomUUID().slice(0, 6) }
                    : create
                const tag = '<hanasand-tool>' + JSON.stringify(action) + '</hanasand-tool>'
                void executeAssistantToolsRef.current(conversation, { ...assistantMessage, content: tag })
                    .catch(() => setStatusNotice('Project setup stopped before the final response.'))
            } else {
                if (create) setStatusNotice('Project setup did not start.')
                drainQueuedPromptsRef.current(conversation.id)
            }
        }
        void persistMessage(message.conversationId, assistantMessage).catch(() => {
            setStatusNotice('Chat history is syncing slowly. The live response is still available.')
        })
    }, [
        conversationsRef, drainQueuedPromptsRef, originatingTurnIdsRef, executeAssistantToolsRef, activeConversationIdRef,
        persistMessage, setConversations, setStatusNotice, isAuthenticated, pendingConversationDraftRef, setPendingConversationDraft,
    ])
}
