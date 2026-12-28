export function resolveChatRequestAdapterState(
    conversation: AIConversation | null,
    usingChatGPT: boolean,
    connected: boolean,
    clientCount: number,
    _statusNotice: string | null = null,
    isSessionRecoveryPending = false,
    modelAvailability: AIModelAvailability | null = null,
) {
    const portalPending = Boolean(conversation?.messages.some(message => message.pending && typeof message.metadata?.promptPortalId === 'string'))
    const hanasandPending = Boolean(conversation?.messages.at(-1)?.pending && typeof conversation?.messages.at(-1)?.metadata?.promptPortalId !== 'string')
    const waiting = usingChatGPT ? portalPending : hanasandPending
    // Runtime health/model status can change during background polling. Only a
    // pending response to this conversation should show a user-facing spinner.
    const isThinking = waiting
    const hasReadyModel = usingChatGPT || connected && clientCount > 0 && !isSessionRecoveryPending && modelAvailability?.state !== 'starting' && modelAvailability?.state !== 'unavailable'
    const readOnly = conversation?.collaboration?.role === 'reviewer'
    const blockedReason = readOnly ? 'Reviewer mode: you can inspect this repository but cannot send prompts.' : null
    return {
        composerAwaitingResponse: !usingChatGPT && waiting, isThinking, hasReadyModel,
        modelAvailable: hasReadyModel, readOnly, blockedReason,
        modelAvailability: usingChatGPT ? null : modelAvailability,
    }
}

export function resolveChatRequestAdapterStateForRuntime(
    conversation: AIConversation | null,
    usingChatGPT: boolean,
    runtime: Pick<{
        isConnected: boolean
        clients: GPT_Client[]
        statusNotice: string | null
        isSessionRecoveryPending: boolean
        modelAvailability: AIModelAvailability | null
    }, 'isConnected' | 'clients' | 'statusNotice' | 'isSessionRecoveryPending' | 'modelAvailability'>,
) {
    return resolveChatRequestAdapterState(conversation, usingChatGPT, runtime.isConnected, runtime.clients.length,
        runtime.statusNotice, runtime.isSessionRecoveryPending, runtime.modelAvailability)
}
