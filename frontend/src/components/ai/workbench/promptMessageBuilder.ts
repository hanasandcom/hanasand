import { buildSystemPrompt } from './systemPrompt'

export function buildPromptMessages({
    conversation, contextMessages, isDraft, prompt, workspaceContext, currentPage, activeModel, conversations,
}: {
    conversation: AIConversation
    contextMessages: AIConversationMessage[]
    isDraft: boolean
    prompt: string
    workspaceContext: string | null
    currentPage: { hostname: string, url: string } | null
    activeModel: string
    conversations: AIConversation[]
}) {
    const asksAboutHistory = /\b(earlier|before|previous|history|other chats|last time|what did i ask|hva spurte jeg|i sta|tidligere|forrige samtale)\b/i.test(prompt)
    const priorChatHistory = asksAboutHistory
        ? conversations.filter(item => item.id !== conversation.id)
            .sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt)).slice(0, 5)
            .map(item => `${item.title}: ${item.messages.filter(message => message.role === 'user' || message.role === 'assistant').slice(-4).map(message => `${message.role}: ${message.content.slice(0, 400)}`).join(' | ')}`)
            .join('\n')
        : null
    const history = isDraft ? conversation.messages : contextMessages
    return [
        { role: 'system' as const, content: buildSystemPrompt({ conversation, workspaceContext, currentPage, activeModel, priorChatHistory }) },
        ...history.filter(message => ['user', 'assistant', 'tool'].includes(message.role))
            .filter(message => !(message.role === 'assistant' && ['queued', 'running'].includes(String(message.metadata?.promptPortalStatus))))
            .map(message => ({ role: message.role === 'tool' ? 'assistant' as const : message.role, content: message.content })),
        { role: 'user' as const, content: prompt },
    ]
}
