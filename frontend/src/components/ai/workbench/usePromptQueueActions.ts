import { useCallback, useEffect, useState } from 'react'
import { resolveModelName } from './helpers'
import type { WorkbenchState } from './useWorkbenchState'
import type { QueuedPrompt } from './promptQueue'
import type { RecoverableStaleTurn } from './staleTurnRecovery'

type SubmitPrompt = (context?: AIConversationMessage[], files?: FileList | File[] | null,
    onSubmitted?: () => void, recovery?: RecoverableStaleTurn, queued?: QueuedPrompt) => Promise<void>

export function usePromptQueueActions(state: WorkbenchState, activeConversation: AIConversation | null,
    sendPrompt: SubmitPrompt) {
    const { interruptRef, drainQueuedPromptsRef, queuedPromptsByConversation, setQueuedPromptsByConversation,
        conversationsRef } = state
    const [nextRequest, setNextRequest] = useState<{ conversationId: string, id: string } | null>(null)
    const queuedPrompts = activeConversation
        ? queuedPromptsByConversation[activeConversation.id] || [] : []
    const moveQueuedPrompt = useCallback((id: string, direction: 'up' | 'down') => {
        const conversationId = activeConversation?.id
        if (!conversationId) return
        setQueuedPromptsByConversation((previous) => {
            const items = [...(previous[conversationId] || [])]
            const index = items.findIndex((item) => item.id === id)
            const nextIndex = index + (direction === 'up' ? -1 : 1)
            if (index < 0 || nextIndex < 0 || nextIndex >= items.length) return previous
            ;[items[index], items[nextIndex]] = [items[nextIndex], items[index]]
            return { ...previous, [conversationId]: items }
        })
    }, [activeConversation?.id, setQueuedPromptsByConversation])
    const editQueuedPrompt = useCallback((id: string, prompt: string) => {
        const conversationId = activeConversation?.id
        const cleanPrompt = prompt.trim()
        if (!conversationId || !cleanPrompt) return
        setQueuedPromptsByConversation((previous) => ({
            ...previous,
            [conversationId]: (previous[conversationId] || []).map((item) => item.id === id
                ? { ...item, prompt: cleanPrompt } : item),
        }))
    }, [activeConversation?.id, setQueuedPromptsByConversation])
    const deleteQueuedPrompt = useCallback((id: string) => {
        if (!activeConversation) return
        const conversationId = activeConversation.id
        setQueuedPromptsByConversation((previous) => ({
            ...previous,
            [conversationId]: (previous[conversationId] || []).filter((item) => item.id !== id),
        }))
    }, [activeConversation, setQueuedPromptsByConversation])
    const sendQueuedPromptNext = useCallback((id: string) => {
        const conversationId = activeConversation?.id
        if (!conversationId) return
        void setQueuedPromptsByConversation((previous) => {
            const items = [...(previous[conversationId] || [])]
            const index = items.findIndex((item) => item.id === id)
            if (index > 0) items.unshift(...items.splice(index, 1))
            return { ...previous, [conversationId]: items }
        }).then(() => setNextRequest({ conversationId, id }))
    }, [activeConversation?.id, setQueuedPromptsByConversation])
    useEffect(() => {
        if (!nextRequest || activeConversation?.id !== nextRequest.conversationId
            || !queuedPrompts.some((item) => item.id === nextRequest.id)) return
        // Publish the interrupt only after the saved queue order is visible in React.
        // Recovery must never observe the interrupt with an older queue snapshot.
        interruptRef.current = nextRequest
        setNextRequest(null)
        drainQueuedPromptsRef.current(nextRequest.conversationId)
    }, [activeConversation?.id, drainQueuedPromptsRef, interruptRef, nextRequest, queuedPrompts])
    const drainQueuedPrompts = useCallback((conversationId: string) => {
        if (!state.queueReady || !state.conversationDraftRestored || state.isSessionRecoveryPending ||
            state.socketRef.current?.readyState !== WebSocket.OPEN || !activeConversation ||
            activeConversation.id !== conversationId || !resolveModelName(activeConversation, state.clients)) return
        const conversation = conversationsRef.current.find((entry) => entry.id === conversationId) ?? activeConversation
        if (!conversation || hasPendingWork(conversation, state.currentUserId)) return
        const next = queuedPromptsByConversation[conversationId]?.[0]
        if (next && conversation.messages.some(message => message.id === next.id)) {
            deleteQueuedPrompt(next.id)
            return
        }
        if (next) void sendPrompt(conversation.messages, null, undefined, undefined, next)
    }, [activeConversation, conversationsRef, queuedPromptsByConversation, sendPrompt, state, deleteQueuedPrompt])
    drainQueuedPromptsRef.current = drainQueuedPrompts
    useEffect(() => {
        if (activeConversation) drainQueuedPromptsRef.current(activeConversation.id)
    }, [activeConversation, queuedPromptsByConversation, state.queueReady, state.clients, state.isConnected, state.modelAvailability,
        state.conversationDraftRestored, state.isSessionRecoveryPending, drainQueuedPromptsRef])
    return { queuedPrompts, moveQueuedPrompt, editQueuedPrompt, deleteQueuedPrompt, sendQueuedPromptNext }
}

export function hasPendingWork(conversation: AIConversation, sender?: string | null) {
    return conversation.messages.some((message) => (!conversation.isGroup || message.authorId === sender) && (message.pending
        || message.role === 'tool' && message.metadata?.toolState === 'running'))
}

export function enqueuePrompt(state: WorkbenchState, conversation: AIConversation, prompt: string,
    files: FileList | File[] | null, onSubmitted?: () => void) {
    const queue = state.queuedPromptsByConversation[conversation.id] || []
    if (queue.length >= 20) {
        state.setStatusNotice('The message queue is full. Send or remove a queued message first.')
        return
    }
    const id = crypto.randomUUID()
    const attachments = Array.from(files || [])
    state.setQueuedPromptsByConversation((previous) => ({
        ...previous,
        [conversation.id]: [...(previous[conversation.id] || []), {
            id, prompt, files: attachments,
        }],
    }))
    state.setComposer('')
    onSubmitted?.()
}
