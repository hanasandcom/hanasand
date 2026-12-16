import { buildSystemPrompt } from './systemPrompt'

export function buildPromptMessages({
    conversation, contextMessages, isDraft, prompt, workspaceContext, currentPage, activeModel, conversations,
    accountContext, coreMemory, deviceContext, imageDataUrls,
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
}) {
    const asksAboutHistory = /\b(earlier|before|previous|history|other chats|last time|what did i ask|hva spurte jeg|i sta|tidligere|forrige samtale)\b/i.test(prompt)
    const verifiedOwnerId = accountContext?.identity.id
    const priorChatHistory = asksAboutHistory && verifiedOwnerId
        ? conversations.filter(item => item.id !== conversation.id && item.ownerId === verifiedOwnerId)
            .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)).slice(0, 5)
            .map(item => `${item.title}: ${item.messages.filter(message => message.role === 'user' || message.role === 'assistant').slice(-4).map(message => `${message.role}: ${message.content.slice(0, 400)}`).join(' | ')}`)
            .join('\n')
        : null
    const history = isDraft ? conversation.messages : contextMessages
    return [
        { role: 'system' as const, content: buildSystemPrompt({
            conversation, workspaceContext, currentPage, activeModel, priorChatHistory,
            accountContext,
            coreMemory, deviceContext,
        }) },
        ...history.filter(message => ['user', 'assistant', 'tool'].includes(message.role))
            .filter(message => !(message.role === 'assistant' && ['queued', 'running'].includes(String(message.metadata?.promptPortalStatus))))
            .map(message => ({ role: message.role === 'tool' ? 'assistant' as const : message.role, content: message.content })),
        { role: 'user' as const, content: imageDataUrls?.length
            ? [{ type: 'text' as const, text: prompt || 'Please describe these images.' }, ...imageDataUrls.map(url => ({ type: 'image_url' as const, image_url: { url } }))]
            : prompt },
    ]
}
