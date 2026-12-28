import { useCallback, useEffect, useRef } from 'react'
import { findRecoverableStaleTurn, type RecoverableStaleTurn } from './staleTurnRecovery'
import { updateConversationState } from './conversationModel'
import type { WorkbenchState } from './useWorkbenchState'
import type { BrowserPage } from './liveBrowser'

export function runningTool(message: AIConversationMessage, now: number) {
    const activities = message.metadata?.toolActivities
    const last = Number(message.metadata?.lastProgressAt) || Date.parse(message.createdAt)
    return now - last < 120000 && Array.isArray(activities) && activities.some(a =>
        a.state === 'running' && !/^agent-\d+-(queued|start)-/.test(a.id))
}

type Send = (context: AIConversationMessage[], files: null, submitted: undefined, recovery: RecoverableStaleTurn) => Promise<void>

export function useStaleTurnRecovery(state: WorkbenchState, conversation: AIConversation | null, pages: BrowserPage[],
    send: Send, persist: (id: string, message: AIConversationMessage) => Promise<void>) {
    const { conversationsRef, setConversations, socketRef, interruptRef, pendingConversationDraftRef,
        setPendingConversationDraft, queuedPromptsByConversation, clients } = state
    const id = conversation?.id
    const messages = conversation?.messages
    const retrying = useRef(new Set<string>())
    const stopTurn = useCallback((timedOut = false) => {
        const active = conversationsRef.current.find(row => row.id === id)
            ?? (pendingConversationDraftRef.current?.id === id ? pendingConversationDraftRef.current : null)
        if (!active) return
        const messages = active.messages.map(m => {
            if (!m.pending || m.role !== 'assistant' || m.metadata?.promptPortalId) return m
            if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify({
                type: 'prompt_cancel', conversationId: active.id, assistantMessageId: m.id,
            }))
            const stopped = { ...m, pending: false,
                ...(timedOut && !m.content.trim() ? { error: true, content: 'The response timed out. Please try again.' } : {}),
                metadata: { ...m.metadata, stopped: true, toolProgressLabel: null } }
            if (pendingConversationDraftRef.current?.id !== active.id) void persist(active.id, stopped).catch(() => undefined)
            return stopped
        })
        const updated = { ...active, messages, updatedAt: new Date().toISOString() }
        updateConversationState(conversationsRef, setConversations, rows => rows.map(row => row.id === active.id ? updated : row))
        if (pendingConversationDraftRef.current?.id === active.id) setPendingConversationDraft(updated)
    }, [id, conversationsRef, setConversations, socketRef, pendingConversationDraftRef, setPendingConversationDraft, persist])

    useEffect(() => {
        if (!id || !messages?.some(m => m.pending) && !interruptRef.current) return
        const check = () => {
            const now = Date.now()
            const active = conversationsRef.current.find(row => row.id === id)
                ?? (pendingConversationDraftRef.current?.id === id ? pendingConversationDraftRef.current : null)
            if (!active) return
            const turn = active.messages.findLast(m => m.pending && m.role === 'assistant' && !m.metadata?.promptPortalId)
            const interrupt = interruptRef.current
            if (interrupt?.conversationId === id) {
                if (!turn || !queuedPromptsByConversation[id]?.some(item => item.id === interrupt.id)) interruptRef.current = null
                else if (!runningTool(turn, now)) {
                    interruptRef.current = null
                    stopTurn()
                    return
                }
            }
            if (!turn) return
            const recovery = findRecoverableStaleTurn(active, now)
            const browser = pages.some(page => page.conversationId === id && page.assistantMessageId === turn.id)
            if (recovery && !browser && !turn.metadata?.retryId &&
                clients.length && socketRef.current?.readyState === WebSocket.OPEN) {
                if (!retrying.current.has(turn.id)) {
                    retrying.current.add(turn.id)
                    void send(recovery.contextMessages, null, undefined, recovery).finally(() => retrying.current.delete(turn.id))
                }
                return
            }
            // Only the initial silent attempt has a ten-second deadline.
            if (stalledTurns(active, pages, now).has(turn.id)) stopTurn(true)
        }
        check()
        const timer = setInterval(check, 500)
        return () => clearInterval(timer)
    }, [id, messages, pages, conversationsRef, queuedPromptsByConversation, interruptRef, socketRef,
        clients, send, stopTurn, pendingConversationDraftRef])
    return useCallback(() => stopTurn(), [stopTurn])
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
