import type { RecoverableStaleTurn } from './staleTurnRecovery'

export function createPromptTurnMessages(
    conversationId: string,
    prompt: string,
    modelName: string,
    files: FileList | File[] | null,
    recovery?: RecoverableStaleTurn,
    uploadedFiles?: Array<{ id: string, name: string, type: string, size: number }>
) {
    const turnTime = Date.now()
    const now = new Date(turnTime).toISOString()
    const userMessage: AIConversationMessage = recovery?.userMessage || {
        id: crypto.randomUUID(),
        role: 'user',
        content: prompt,
        createdAt: now,
        modelName,
        ...(files?.length ? { metadata: { files: uploadedFiles || Array.from(files).map(file => ({
            name: file.name, type: file.type, size: file.size,
        })) } } : {}),
    }
    const assistantMessage: AIConversationMessage = recovery ? {
        ...recovery.assistantMessage, error: false,
        metadata: { ...recovery.assistantMessage.metadata, retryId: recovery.requestId, lastProgressAt: Date.now() },
        content: '',
        pending: true,
        modelName,
    } : {
        id: `${conversationId}-assistant-${crypto.randomUUID()}`,
        role: 'assistant',
        content: '',
        pending: true,
        createdAt: new Date(turnTime + 1).toISOString(),
        modelName,
    }
    return { userMessage, assistantMessage }
}

export function appendPromptTurn(
    messages: AIConversationMessage[],
    userMessage: AIConversationMessage,
    assistantMessage: AIConversationMessage,
    recovering: boolean
) {
    return recovering
        ? [...messages.slice(0, -2), userMessage, assistantMessage]
        : [...messages, userMessage, assistantMessage]
}

export function serializePromptUserMessage(message: AIConversationMessage) {
    return {
        id: message.id,
        content: message.content,
        createdAt: message.createdAt,
        files: Array.isArray(message.metadata?.files) ? message.metadata.files.map((file) => {
            const item = file as Record<string, unknown>
            return {
                ...(typeof item.id === 'string' && item.id.length <= 160 ? { id: item.id } : {}),
                name: typeof item.name === 'string' ? item.name : 'Attachment',
                type: typeof item.type === 'string' ? item.type : 'application/octet-stream',
            }
        }) : [],
    }
}

export function buildPromptSocketRequest<TMessage>(input: {
    conversationId: string
    assistantMessageId: string
    userMessage: AIConversationMessage
    requestId?: string
    clientName: string
    messages: TMessage[]
    priority: 'instant' | 'normal'
}) {
    return {
        type: 'prompt_request',
        conversationId: input.conversationId,
        assistantMessageId: input.assistantMessageId,
        userMessage: serializePromptUserMessage(input.userMessage),
        ...(input.requestId ? { requestId: input.requestId, recoverResponse: true } : {}),
        clientName: input.clientName,
        messages: input.messages,
        maxTokens: 1024,
        temperature: 0.35,
        priority: input.priority,
    } as const
}
