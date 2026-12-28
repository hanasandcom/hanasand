export type RecoverableStaleTurn = {
    userMessage: AIConversationMessage;
    assistantMessage: AIConversationMessage;
    contextMessages: AIConversationMessage[];
    requestId: string;
}

export function findRecoverableStaleTurn(
    conversation: AIConversation | null,
    now = Date.now(),
    staleAfterMs = 10000,
    confirmedMissing = false, sender?: string | null
): RecoverableStaleTurn | null {
    const messages = conversation?.messages || []
    const assistantMessage = messages.at(-1)
    const userMessage = messages.at(-2)
    if (!assistantMessage || assistantMessage.role !== 'assistant' || (!assistantMessage.pending && !isTimeout(assistantMessage)) || (!confirmedMissing && assistantMessage.content.trim())) return null
    // Replaying the original prompt discards the worker context and can repeat work.
    const activities = assistantMessage.metadata?.toolActivities
    if (Array.isArray(activities) && activities.some(a => /^agent-\d+-(start|end)-/.test(a?.id))) return null
    if (assistantMessage.metadata?.agentThread || assistantMessage.metadata?.retryId || assistantMessage.metadata?.promptPortalId ||
        assistantMessage.metadata?.stopped || (!confirmedMissing && assistantMessage.metadata?.toolActivities)) return null
    if (!userMessage || userMessage.role !== 'user' || !userMessage.content.trim()) return null
    if (conversation?.isGroup && (!sender || userMessage.authorId !== sender || assistantMessage.authorId !== sender)) return null
    if (Array.isArray(userMessage.metadata?.files) && userMessage.metadata.files.length) return null
    const createdAt = Date.parse(assistantMessage.createdAt)
    if (!isTimeout(assistantMessage) && (!Number.isFinite(createdAt) || now - createdAt < staleAfterMs)) return null
    return {
        userMessage,
        assistantMessage,
        contextMessages: messages.slice(0, -2),
        requestId: `resume-${assistantMessage.id}`,
    }
}

export function isTimeout(message?: AIConversationMessage) {
    return Boolean(message?.role === 'assistant' && message.error && !message.metadata?.retryId &&
        !message.metadata?.stopped && !message.metadata?.promptPortalId &&
        /^(?:Could not complete the browser request|The AI tool service disconnected before this request started|Could not verify the earlier action without repeating it|No update received for two minutes\.|The response timed out\.|Hanasand AI timed out while working on this request\.)/.test(message.content))
}

export function stillSilent(state: import('./useWorkbenchState').WorkbenchState, id: string, turn: string) {
    const row = state.conversationsRef.current.find(item => item.id === id) ?? state.pendingConversationDraftRef.current
    return row?.id === id && state.activeConversationIdRef.current === id &&
        findRecoverableStaleTurn(row, Date.now(), 10000, true, state.currentUserId)?.assistantMessage.id === turn
}
