export function resolveChatRequestAdapterState(
    conversation: AIConversation | null,
    usingChatGPT: boolean,
    connected: boolean,
    clientCount: number
) {
    const portalPending = Boolean(conversation?.messages.some(message => message.pending && typeof message.metadata?.promptPortalId === 'string'))
    const hanasandPending = Boolean(conversation?.messages.at(-1)?.pending && typeof conversation?.messages.at(-1)?.metadata?.promptPortalId !== 'string')
    const waiting = usingChatGPT ? portalPending : hanasandPending
    const isThinking = waiting || !usingChatGPT && (
        conversation?.metrics?.status === 'preparing' || conversation?.metrics?.status === 'generating'
    )
    const hasReadyModel = usingChatGPT || connected && clientCount > 0
    const readOnly = conversation?.collaboration?.role === 'reviewer'
    const blockedReason = readOnly ? 'Reviewer mode: you can inspect this repository but cannot send prompts.'
        : !conversation ? usingChatGPT ? 'Preparing conversation…' : 'Starting a chat…'
            : !hasReadyModel ? 'Hanasand GPT is unavailable right now.' : null
    return { composerAwaitingResponse: !usingChatGPT && waiting, isThinking, hasReadyModel, readOnly, blockedReason }
}
