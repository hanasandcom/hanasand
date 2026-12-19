import { useEffect } from 'react'
import { updateConversationState } from './conversationModel'
import type { WorkbenchState } from './useWorkbenchState'
import type { BrowserPage } from './liveBrowser'

// A silent request may already have taken an action. Never send it again automatically.
export function useStaleTurnRecovery(state: WorkbenchState, conversation: AIConversation | null, pages: BrowserPage[]) {
    const { conversationsRef, setConversations } = state
    const id = conversation?.id
    const messages = conversation?.messages
    useEffect(() => {
        if (!id || !messages?.some(item => item.role === 'assistant' && item.pending)) return
        const check = () => {
            const now = Date.now()
            const active = conversationsRef.current.find(item => item.id === id)
            if (!active || !stalledTurns(active, pages, now).size) return
            updateConversationState(conversationsRef, setConversations, rows => rows.map(row => {
                if (row.id !== id) return row
                const stalled = stalledTurns(row, pages, now)
                return { ...row, messages: row.messages.map(message => stalled.has(message.id) ? {
                    ...message, pending: false, error: true,
                    content: message.content || 'No update received for two minutes. Check the result before retrying.',
                    metadata: { ...message.metadata, toolProgressLabel: null, interrupted: !message.content },
                } : message) }
            }))
        }
        check()
        const timer = setInterval(check, 5000)
        return () => clearInterval(timer)
    }, [id, messages, pages, conversationsRef, setConversations])
}

export function stalledTurns(conversation: AIConversation, pages: BrowserPage[], now: number) {
    const stalled = new Set<string>()
    for (const message of conversation.messages) {
        if (!message.pending || message.role !== 'assistant' || message.metadata?.promptPortalId) continue
        const last = Math.max(Date.parse(message.createdAt) || 0, Number(message.metadata?.lastProgressAt) || 0,
            ...pages.filter(page => page.conversationId === conversation.id && page.assistantMessageId === message.id)
                .map(page => page.lastUpdate))
        if (now - last >= 120000) stalled.add(message.id)
    }
    return stalled
}
