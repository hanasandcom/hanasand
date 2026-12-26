import { buildSystemPrompt } from './systemPrompt'

export function chatHistory(messages: AIConversationMessage[]) {
    return messages.flatMap(({ role, content, pending, error, metadata }) => {
        if (role === 'tool' || pending || error || !content.trim()) return []
        if (role === 'assistant' && ['queued', 'running'].includes(String(metadata?.promptPortalStatus))) return []
        return [{ role, content }]
    })
}

export function buildPromptMessages({
    conversation, contextMessages, isDraft, prompt, workspaceContext, currentPage, activeModel, conversations,
    accountContext, coreMemory, deviceContext, imageDataUrls,
    hasAuthenticatedSession = false,
}: {
    conversation: AIConversation
    contextMessages: AIConversationMessage[]
    isDraft: boolean
    prompt: string
    workspaceContext: string | null
    currentPage: { hostname: string, url: string } | null
    activeModel: string
    conversations: AIConversation[]
    accountContext: { identity: { id: string, name: string | null, username: string }, organizations: Array<{ id: string, name: string, role: string }> } | null
    coreMemory: Array<{ id: string, content: string }>
    deviceContext: { browser: string, operatingSystem: string, operatingSystemVersion: string | null, screen: string, sessionDuration: string } | null
    imageDataUrls?: string[]
    hasAuthenticatedSession?: boolean
}) {
    const asksAboutHistory = /\b(earlier|before|previous|history|other chats|last time|what did i ask|hva spurte jeg|i sta|tidligere|forrige samtale)\b/i.test(prompt)
    const verifiedOwnerId = accountContext?.identity.id
    const priorChatHistory = asksAboutHistory && verifiedOwnerId
        ? conversations.filter(item => item.id !== conversation.id && item.ownerId === verifiedOwnerId)
            .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)).slice(0, 5)
            .map(item => `${item.title}: ${chatHistory(item.messages).slice(-4).map(message => `${message.role}: ${message.content.slice(0, 400)}`).join(' | ')}`)
            .join('\n')
        : null
    const history = isDraft ? conversation.messages : contextMessages
    return [
        { role: 'system' as const, content: buildSystemPrompt({
            conversation, workspaceContext, currentPage, activeModel, priorChatHistory,
            accountContext,
            hasAuthenticatedSession,
            coreMemory, deviceContext,
        }) },
        ...chatHistory(history),
        { role: 'user' as const, content: imageDataUrls?.length
            ? [{ type: 'text' as const, text: prompt || 'Please describe these images.' }, ...imageDataUrls.map(url => ({ type: 'image_url' as const, image_url: { url } }))]
            : prompt },
    ]
}
