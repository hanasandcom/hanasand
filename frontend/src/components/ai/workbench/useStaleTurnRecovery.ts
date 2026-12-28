import { probeTurn } from './turnProbe'
import { useCallback, useEffect, useRef } from 'react'
import { isTimeout, findRecoverableStaleTurn, type RecoverableStaleTurn } from './staleTurnRecovery'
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
    const { currentUserId, conversationsRef, setConversations, socketRef, interruptRef, pendingConversationDraftRef,
        setPendingConversationDraft, queuedPromptsByConversation, clients } = state
    const id = conversation?.id
    const messages = conversation?.messages
    const probeAfter = useRef({id: '', at: 0})
    const stopTurn = useCallback((timedOut = false) => {
        const active = conversationsRef.current.find(row => row.id === id)
            ?? (pendingConversationDraftRef.current?.id === id ? pendingConversationDraftRef.current : null)
        if (!active) return
        const messages = active.messages.map(m => {
            if (active.isGroup && (!currentUserId || m.authorId !== currentUserId)) return m
            if (!m.pending || m.role !== 'assistant' || m.metadata?.promptPortalId) return m
            if (socketRef.current?.readyState === WebSocket.OPEN) socketRef.current.send(JSON.stringify({
                type: 'prompt_cancel', conversationId: active.id, assistantMessageId: m.id,
            }))
            const stopped = { ...m, pending: false,
                ...(timedOut && !m.content.trim() ? { error: true, content: 'The connection ended before an answer arrived. Automatic recovery could not finish.' } : {}),
                metadata: { ...m.metadata, stopped: true, toolProgressLabel: null } }
            if (pendingConversationDraftRef.current?.id !== active.id) void persist(active.id, stopped).catch(() => undefined)
            return stopped
        })
        const updated = { ...active, messages, updatedAt: new Date().toISOString() }
        updateConversationState(conversationsRef, setConversations, rows => rows.map(row => row.id === active.id ? updated : row))
        if (pendingConversationDraftRef.current?.id === active.id) setPendingConversationDraft(updated)
    }, [currentUserId, id, conversationsRef, setConversations, socketRef, pendingConversationDraftRef, setPendingConversationDraft, persist])

    useEffect(() => {
        if (!id || !messages?.some(m => m.pending) && !isTimeout(messages?.at(-1)) && !interruptRef.current) return
        const check = () => {
            const now = Date.now()
            const active = conversationsRef.current.find(row => row.id === id)
                ?? (pendingConversationDraftRef.current?.id === id ? pendingConversationDraftRef.current : null)
            if (!active) return
            const turn = active.messages.findLast(m => m.pending && m.role === 'assistant' && !m.metadata?.promptPortalId)
                ?? (isTimeout(active.messages.at(-1)) ? active.messages.at(-1) : undefined)
            const interrupt = interruptRef.current
            if (interrupt?.conversationId === id) {
                if (!turn || !queuedPromptsByConversation[id]?.some(item => item.id === interrupt.id)) interruptRef.current = null
                else if (!runningTool(turn, now)) {
                    interruptRef.current = null
                    stopTurn()
                    return
                }
            }
            if (!turn || (active.isGroup && (!currentUserId || turn.authorId !== currentUserId))) return
            const recovery = findRecoverableStaleTurn(active, now, 10000, false, currentUserId)
            const browser = pages.some(page => page.conversationId === id && page.assistantMessageId === turn.id)
            const expired = isTimeout(turn) || stalledTurns(active, pages, now).has(turn.id)
            const socket = socketRef.current
            if ((!recovery || browser) && !expired) return
            if (!clients.length || socket?.readyState !== WebSocket.OPEN) return
            if (probeAfter.current.id === turn.id && probeAfter.current.at > now) return
            probeAfter.current = { id: turn.id, at: now + 10000 }
            void probeTurn(socket, id, turn.id).then(status => {
                if (status !== 'missing' || socketRef.current !== socket || state.activeConversationIdRef.current !== id) return
                const latest = conversationsRef.current.find(row => row.id === id) ?? pendingConversationDraftRef.current
                const current = latest?.messages.find(m => m.id === turn.id)
                if (!latest || latest.id !== id || !current || (!current.pending && !isTimeout(current)) || current.metadata?.retryId !== turn.metadata?.retryId) return
                const retry = findRecoverableStaleTurn(latest, Date.now(), 10000, expired, currentUserId)
                if (retry && retry.assistantMessage.id === turn.id && (!browser || expired)) void send(retry.contextMessages, null, undefined, retry)
                else if (expired && stalledTurns(latest, pages, Date.now()).has(turn.id)) stopTurn(true)
            })
        }
        check()
        const timer = setInterval(check, 500)
        return () => clearInterval(timer)
    }, [currentUserId, id, messages, pages, conversationsRef, queuedPromptsByConversation, interruptRef, socketRef,
        clients, send, stopTurn, pendingConversationDraftRef, state.activeConversationIdRef])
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
