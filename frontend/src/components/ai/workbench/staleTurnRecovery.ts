export type RecoverableStaleTurn = {
    userMessage: AIConversationMessage;
    assistantMessage: AIConversationMessage;
    contextMessages: AIConversationMessage[];
    requestId: string;
}

export function findRecoverableStaleTurn(
    conversation: AIConversation | null,
    now = Date.now(),
    staleAfterMs = 10000
): RecoverableStaleTurn | null {
    const messages = conversation?.messages || []
    const assistantMessage = messages.at(-1)
    const userMessage = messages.at(-2)
    if (!assistantMessage || assistantMessage.role !== 'assistant' || !assistantMessage.pending || assistantMessage.content.trim()) return null
    if (assistantMessage.metadata?.retryId || assistantMessage.metadata?.promptPortalId ||
        assistantMessage.metadata?.stopped || assistantMessage.metadata?.toolActivities) return null
    if (!userMessage || userMessage.role !== 'user' || !userMessage.content.trim()) return null
    if (Array.isArray(userMessage.metadata?.files) && userMessage.metadata.files.length) return null
    const createdAt = Date.parse(assistantMessage.createdAt)
    if (!Number.isFinite(createdAt) || now - createdAt < staleAfterMs) return null
    return {
        userMessage,
        assistantMessage,
        contextMessages: messages.slice(0, -2),
        requestId: `resume-${assistantMessage.id}`,
    }
}

export function stillSilent(state: import('./useWorkbenchState').WorkbenchState, id: string, turn: string) {
    const row = state.conversationsRef.current.find(item => item.id === id) ?? state.pendingConversationDraftRef.current
    const last = row?.id === id ? row.messages.at(-1) : undefined
    return last?.pending && last.id === turn && !last.content && !last.metadata?.toolActivities
}
