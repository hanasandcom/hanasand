import { useCallback, useEffect, useRef } from 'react'
import { resolveModelName } from './helpers'
import type { WorkbenchState } from './useWorkbenchState'
import type { QueuedPrompt } from './promptQueue'
import type { RecoverableStaleTurn } from './staleTurnRecovery'

type SubmitPrompt = (context?: AIConversationMessage[], files?: FileList | File[] | null,
    onSubmitted?: () => void, recovery?: RecoverableStaleTurn, queued?: QueuedPrompt) => Promise<void>

export function usePromptQueueActions(state: WorkbenchState, activeConversation: AIConversation | null,
    sendPrompt: SubmitPrompt) {
    const claimedPromptIds = useRef(new Set<string>())
    const { drainQueuedPromptsRef, queuedPromptsByConversation, setQueuedPromptsByConversation,
        conversationsRef } = state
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
        // Prioritize without cancelling the in-flight turn. The drain effect observes the saved order.
        void setQueuedPromptsByConversation(previous => ({
            ...previous, [conversationId]: prioritizePrompt(previous[conversationId] || [], id),
        }))
    }, [activeConversation?.id, setQueuedPromptsByConversation])
    const drainQueuedPrompts = useCallback((conversationId: string) => {
        if (!state.queueReady || !state.conversationDraftRestored || state.isSessionRecoveryPending ||
            state.socketRef.current?.readyState !== WebSocket.OPEN || !activeConversation ||
            activeConversation.id !== conversationId || !resolveModelName(activeConversation, state.clients)) return
        const conversation = conversationsRef.current.find((entry) => entry.id === conversationId) ?? activeConversation
        if (!conversation || hasPendingWork(conversation, state.currentUserId)) return
        const next = queuedPromptsByConversation[conversationId]?.[0]
        if (next && conversation.messages.some(message => next.answerId ? message.id===next.answerId && !message.pending : message.id === next.id)) {
            claimedPromptIds.current.delete(next.id)
            deleteQueuedPrompt(next.id)
            return
        }
        if (!next || !claimQueuedPrompt(claimedPromptIds.current, next.id)) return
        void sendPrompt(conversation.messages, null, undefined, undefined, next).finally(() => {
            const latest = conversationsRef.current.find(entry => entry.id === conversationId)
            if (!latest?.messages.some(message => message.id === next.id)) claimedPromptIds.current.delete(next.id)
        })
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

export async function enqueuePrompt(state: WorkbenchState, conversation: AIConversation, prompt: string,
    files: FileList | File[] | null, onSubmitted?: () => void) {
    const id = crypto.randomUUID()
    const attachments = Array.from(files || [])
    const answerId=state.isAuthenticated?crypto.randomUUID():undefined
    const saved=await state.setQueuedPromptsByConversation((previous) => ({
        ...previous,
        [conversation.id]: [...(previous[conversation.id] || []), {
            id, prompt, files: attachments, ...(answerId ? {answerId} : {}),
        }],
    }))
    if(saved===false || (state.composerRef && state.composerRef.current!==state.composer) || state.activeConversationIdRef?.current && state.activeConversationIdRef.current!==conversation.id)return
    state.setComposer('')
    onSubmitted?.()
}

export function prioritizePrompt(items: QueuedPrompt[], id: string) {
    const index = items.findIndex(item => item.id === id)
    if (index <= 0) return items
    return [items[index], ...items.slice(0, index), ...items.slice(index + 1)]
}

export function claimQueuedPrompt(claimed: Set<string>, id: string) {
    if (claimed.has(id)) return false
    claimed.add(id)
    return true
}
