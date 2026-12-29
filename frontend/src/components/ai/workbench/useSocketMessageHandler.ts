import {acknowledgePrompt} from './durablePrompt'
import { flushSync } from 'react-dom'
import { applyConversationUpdate } from './conversationUpdate'
import { useLiveBrowser } from './liveBrowser'
import { useEffect, useState } from 'react'
import { applyImageEvent, type ImageBatches } from './imageSlots'
import normalizeClient from '@/components/gpt/normalizeClient'
import { updateConversationState } from './conversationModel'
import { markInferenceProgress, markInferenceStarted, type InferenceTiming } from './inferenceTiming'
import { sanitizeRemoteUserMessage, applyToolProgress, findAssistantMessageIndex } from './toolProgressMessages'
import type { WorkbenchState } from './useWorkbenchState'
export function useSocketMessageHandler(
    state: WorkbenchState,
    persistAssistantMessageFromEvent: (message: GptSocketMessage) => Promise<void>
) {
    const browser = useLiveBrowser(state)
    const receiveBrowser = browser.receive
    const [batches, setBatches] = useState<ImageBatches>([])
    useEffect(() => {
        if (!batches.length) return
        const timer = setTimeout(() => {
            const now = Date.now()
            setBatches(items => items.filter(item => item.expires > now))
        }, Math.max(1, batches[0].expires - Date.now()))
        return () => clearTimeout(timer)
    }, [batches])
    useEffect(() => { setBatches([]) }, [state.currentUserId, state.isAuthenticated])
    const { isAuthenticated, handleSocketMessageRef, setParticipants, setClients,
        setModelAvailability, setConversations, conversationsRef } = state
    useEffect(() => {
        handleSocketMessageRef.current = (message: GptSocketMessage) => {
            if(acknowledgePrompt(message,state))return
            if (message.type === 'join') {
                setParticipants(message.participants || 0); return
            }
            if (message.type === 'snapshot') {
                const normalized = (message.clients || []).map(normalizeClient)
                setParticipants(message.participants || normalized.length); setClients(normalized)
                if (message.availability) setModelAvailability(message.availability)
                return
            }
            if (message.type === 'update' && message.client) {
                const normalizedClient = normalizeClient(message.client)
                if (message.availability) setModelAvailability(message.availability); setParticipants(message.participants || 0)
                setClients((prev) => {
                    const existing = prev.find((client) => client.name === normalizedClient.name)
                    return existing
                        ? prev.map((client) => client.name === normalizedClient.name ? normalizedClient : client)
                        : [...prev, normalizedClient]
                })
                setConversations((prev) => prev.map((conversation) => (
                    conversation.activeModel === normalizedClient.name || conversation.preferredModel === normalizedClient.name
                        ? { ...conversation, metrics: normalizedClient.model }
                        : conversation
                )))
                return
            }
            if (!message.conversationId) return
            if (message.type === 'conversation_updated') {
                if (!isAuthenticated) return
                updateConversationState(conversationsRef, setConversations, rows => applyConversationUpdate(rows, message))
                return
            }
            const turnId = message.assistantMessageId || message.turnId
            if (turnId && message.type?.startsWith('prompt_')) {
                const row = conversationsRef.current.find(c => c.id === message.conversationId)?.messages.find(m => m.id === turnId)
                if (row?.metadata?.stopped || (row?.metadata?.retryId && row.metadata.retryId !== message.requestId)) return
            }
            if (message.type === 'prompt_browser' || message.type === 'browser_notice') return receiveBrowser(message)
            if (message.type === 'image_slots' || message.type === 'image_ready'
                || message.type === 'image_preview' || message.type === 'prompt_started') {
                const now = Date.now()
                setBatches(items => applyImageEvent(items, message, now))
                if (message.type !== 'prompt_started') return
            }
            const applyMessage = () => updateConversationState(conversationsRef, setConversations, (prev) => prev.map((conversation) => {
                if (conversation.id !== message.conversationId) return conversation
                if (message.type === 'prompt_started') {
                    const eventId = message.assistantMessageId || message.turnId
                    const startedAt = Date.now()
                    const alreadyHasTurn = eventId && conversation.messages.some((entry) => entry.id === eventId)
                    const messages = [...conversation.messages]
                    const remoteUserMessage = sanitizeRemoteUserMessage(message.userMessage)
                    if (remoteUserMessage && !messages.some((entry) => entry.role === 'user' && entry.id === remoteUserMessage.id)) {
                        messages.push({
                            ...remoteUserMessage,
                            modelName: message.clientName || conversation.activeModel,
                        })
                    }
                    if (!alreadyHasTurn && eventId) messages.push({
                        id: eventId,
                        role: 'assistant' as const,
                        content: '',
                        pending: true,
                        createdAt: new Date().toISOString(),
                        modelName: message.clientName || conversation.activeModel,
                    })
                    const assistantIndex = eventId ? messages.findIndex(entry => entry.id === eventId) : -1
                    if (assistantIndex >= 0) {
                        const assistant = messages[assistantIndex]
                        const timing = assistant.metadata?.inferenceTiming as InferenceTiming | undefined
                        messages[assistantIndex] = { ...assistant,
                            metadata: { ...assistant.metadata, inferenceTiming: markInferenceStarted(timing, startedAt) } }
                    }
                    return {
                        ...conversation,
                        activeModel: message.clientName || conversation.activeModel,
                        updatedAt: new Date().toISOString(),
                        metrics: message.metrics || conversation.metrics,
                        messages,
                    }
                }
                if (message.type === 'prompt_tool' && message.toolId) {
                    return applyToolProgress(conversation, message)
                }
                if (message.type === 'prompt_delta' || message.type === 'prompt_complete') {
                    return applyAssistantProgress(conversation, message)
                }
                if (message.type === 'prompt_error') {
                    return applyAssistantError(conversation, message)
                }
                return conversation
            }))
            if (message.type === 'prompt_complete') flushSync(applyMessage)
            else applyMessage()
            if (message.type === 'prompt_tool' || message.type === 'prompt_complete' || message.type === 'prompt_error') {
                if (message.type === 'prompt_complete') void persistAssistantMessageFromEvent(message)
                else setTimeout(() => void persistAssistantMessageFromEvent(message), 0)
            }
        }
    }, [conversationsRef, handleSocketMessageRef, isAuthenticated, persistAssistantMessageFromEvent,
        receiveBrowser, setClients, setConversations, setModelAvailability, setParticipants])
    return { imageBatches: batches, browser }
}

function applyAssistantProgress(conversation: AIConversation, message: GptSocketMessage) {
    const messages = [...conversation.messages]
    const assistantIndex = findAssistantMessageIndex(messages, message)
    const now = Date.now()
    if (assistantIndex >= 0) {
        const assistant = messages[assistantIndex]
        const timing = assistant.metadata?.inferenceTiming as InferenceTiming | undefined
        messages[assistantIndex] = {
            ...assistant,
            modelName: message.clientName || assistant.modelName || conversation.activeModel,
            content: message.content || (assistant.metadata?.interrupted ? '' : assistant.content) + (message.delta || ''),
            pending: message.type === 'prompt_delta',
            error: false,
            metadata: {
                ...(assistant.metadata || {}), lastProgressAt: now, interrupted: false,
                inferenceTiming: markInferenceProgress(timing, now, message.type === 'prompt_complete'),
                artifacts: message.artifacts || (assistant.metadata?.artifacts as AIArtifact[] | undefined) || [],
                ...(message.type === 'prompt_complete' || message.type === 'prompt_error' ? { toolProgressLabel: null } : {}),
            },
        }
    } else if (message.type === 'prompt_complete') {
        messages.push({
            id: message.assistantMessageId || message.turnId || `${conversation.id}-assistant-${Date.now()}`,
            role: 'assistant',
            content: message.content || '',
            pending: false,
            createdAt: new Date().toISOString(),
            modelName: message.clientName || conversation.activeModel,
            metadata: { artifacts: message.artifacts || [] },
        })
    }
    return {
        ...conversation,
        updatedAt: new Date().toISOString(),
        activeModel: message.clientName || conversation.activeModel,
        metrics: message.metrics || conversation.metrics,
        messages,
    }
}

function applyAssistantError(conversation: AIConversation, message: GptSocketMessage) {
    const messages = [...conversation.messages]
    const index = findAssistantMessageIndex(messages, message)
    const target = index >= 0 ? messages[index] : null
    if (target) {
        messages[index] = {
            ...target,
            content: message.error || target.content || 'The model failed to answer this prompt.',
            pending: false,
            error: true,
            metadata: { ...(target.metadata || {}), toolProgressLabel: null },
        }
    } else {
        messages.push({
            id: message.assistantMessageId || message.turnId || `${conversation.id}-assistant-${Date.now()}`,
            role: 'assistant',
            content: message.error || 'The model failed to answer this prompt.',
            pending: false,
            error: true,
            createdAt: new Date().toISOString(),
        })
    }
    return { ...conversation, updatedAt: new Date().toISOString(), metrics: message.metrics || conversation.metrics, messages }
}
