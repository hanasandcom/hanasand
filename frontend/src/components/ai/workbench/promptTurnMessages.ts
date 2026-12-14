import type { RecoverableStaleTurn } from './staleTurnRecovery'

export function createPromptTurnMessages(
    conversationId: string,
    prompt: string,
    modelName: string,
    files: FileList | File[] | null,
    recovery?: RecoverableStaleTurn
) {
    const now = new Date().toISOString()
    const userMessage: AIConversationMessage = recovery?.userMessage || {
        id: crypto.randomUUID(),
        role: 'user',
        content: prompt,
        createdAt: now,
        modelName,
        ...(files?.length ? { metadata: { files: Array.from(files).map(file => ({ name: file.name, type: file.type, size: file.size })) } } : {}),
    }
    const assistantMessage: AIConversationMessage = recovery ? {
        ...recovery.assistantMessage,
        content: '',
        pending: true,
        modelName,
    } : {
        id: `${conversationId}-assistant-${Date.now()}`,
        role: 'assistant',
        content: '',
        pending: true,
        createdAt: now,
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
