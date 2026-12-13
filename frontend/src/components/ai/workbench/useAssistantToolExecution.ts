import { useEffect } from 'react'
import { resolveAssistantToolCalls } from './toolTags'
import { updateConversationState } from './conversationModel'
import type { WorkbenchState } from './useWorkbenchState'

export function useAssistantToolExecution(
    state: WorkbenchState,
    persistMessage: (conversationId: string, message: AIConversationMessage) => Promise<void>
) {
    const { executeAssistantToolsRef, runToolCallRef, conversationsRef, setConversations } = state
    useEffect(() => {
        executeAssistantToolsRef.current = async (conversation, message) => {
            const toolCalls = resolveAssistantToolCalls(message.content, conversation)
            if (!toolCalls.length) return
            const executeToolCall = async (toolCall: typeof toolCalls[number]) => {
                const toolMessageId = crypto.randomUUID()
                const browserHost = toolCall.action === 'browser_task' && toolCall.url
                    ? (() => { try { return new URL(toolCall.url).hostname } catch { return toolCall.url } })()
                    : null
                let runningMessage: AIConversationMessage = {
                    id: toolMessageId,
                    role: 'tool',
                    content: browserHost ? `Browsing ${browserHost}…` : `Running ${toolCall.action}…`,
                    createdAt: new Date().toISOString(),
                    metadata: {
                        tool: toolCall.action,
                        toolState: 'running',
                        ...(toolCall.action === 'browser_task' ? { browserUrl: toolCall.url } : {}),
                    },
                }
                updateConversationState(conversationsRef, setConversations, (prev) => prev.map((entry) => entry.id === conversation.id
                    ? { ...entry, updatedAt: new Date().toISOString(), messages: [...entry.messages, runningMessage] }
                    : entry))
                void persistMessage(conversation.id, withoutTransientBrowserFrame(runningMessage))
                const latestConversation = conversationsRef.current.find((entry) => entry.id === conversation.id) || conversation
                let result: Awaited<ReturnType<typeof runToolCallRef.current>>
                try {
                    result = await runToolCallRef.current(latestConversation, toolCall, (event) => {
                        if (toolCall.action !== 'browser_task') return
                        const stage = typeof event.stage === 'string' ? event.stage : 'requesting'
                        const eventUrl = typeof event.url === 'string'
                            ? event.url
                            : typeof event.target === 'string' ? event.target : undefined
                        const host = eventUrl ? browserHostForUrl(eventUrl) : browserHost
                        const activity = typeof event.label === 'string'
                            ? event.label
                            : stage === 'frame'
                                ? event.title ? `Viewing ${String(event.title)}` : `Updating page preview on ${host || 'page'}`
                                : `Loading ${host || 'page'}`
                        runningMessage = {
                            ...runningMessage,
                            content: `Browsing ${host || 'page'}…`,
                            metadata: {
                                ...runningMessage.metadata,
                                browserStage: stage,
                                browserActivity: activity,
                                ...(host ? { browserHost: host } : {}),
                                ...(eventUrl ? { browserUrl: eventUrl } : {}),
                                ...(typeof event.title === 'string' ? { browserTitle: event.title } : {}),
                                ...(typeof event.textExcerpt === 'string' ? { browserExcerpt: event.textExcerpt } : {}),
                                ...(typeof event.capturedAt === 'string' ? { browserCapturedAt: event.capturedAt } : {}),
                                ...(isBrowserFrame(event.screenshot) ? { browserFrame: event.screenshot } : {}),
                            },
                        }
                        updateConversationState(conversationsRef, setConversations, (prev) => prev.map((entry) => entry.id === conversation.id
                            ? { ...entry, updatedAt: new Date().toISOString(), messages: entry.messages.map((item) => item.id === toolMessageId ? runningMessage : item) }
                            : entry))
                        void persistMessage(conversation.id, withoutTransientBrowserFrame(runningMessage))
                    })
                } catch (error) {
                    result = {
                        ok: false,
                        message: error instanceof Error ? `Tool ${toolCall.action} failed: ${error.message}` : `Tool ${toolCall.action} failed.`,
                    }
                }
                const toolMessage: AIConversationMessage = {
                    id: toolMessageId,
                    role: 'tool',
                    content: result.message,
                    error: !result.ok,
                    createdAt: new Date().toISOString(),
                    metadata: {
                        ...runningMessage.metadata,
                        tool: toolCall.action,
                        toolState: result.ok ? 'completed' : 'error',
                        ...(result.artifacts ? { artifacts: result.artifacts } : {}),
                    },
                }
                updateConversationState(conversationsRef, setConversations, (prev) => prev.map((entry) => entry.id === conversation.id
                    ? { ...entry, updatedAt: new Date().toISOString(), messages: entry.messages.map((item) => item.id === toolMessageId ? toolMessage : item) }
                    : entry))
                void persistMessage(conversation.id, withoutTransientBrowserFrame(toolMessage))
            }
            if (toolCalls.length > 1 && toolCalls.every((toolCall) => toolCall.action === 'browser_task')) {
                await Promise.all(toolCalls.map(executeToolCall))
            } else {
                for (const toolCall of toolCalls) await executeToolCall(toolCall)
            }
        }
    }, [conversationsRef, executeAssistantToolsRef, persistMessage, runToolCallRef, setConversations])
}

function browserHostForUrl(url: string) {
    try { return new URL(url).hostname } catch { return url }
}

function isBrowserFrame(value: unknown): value is { encoding: 'jpeg'; image: string; width: number; height: number } {
    if (!value || typeof value !== 'object') return false
    const frame = value as Record<string, unknown>
    return frame.encoding === 'jpeg' && typeof frame.image === 'string'
        && frame.image.length <= 1_500_000 && typeof frame.width === 'number' && typeof frame.height === 'number'
}

export function withoutTransientBrowserFrame(message: AIConversationMessage): AIConversationMessage {
    if (!message.metadata?.browserFrame) return message
    const metadata = { ...message.metadata }
    delete metadata.browserFrame
    return { ...message, metadata }
}
