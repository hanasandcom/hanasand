import { projectProgress } from './projectProgress'
import { useEffect } from 'react'
import { resolveAssistantToolCalls } from './toolTags'
import { updateConversationState } from './conversationModel'
import type { WorkbenchState } from './useWorkbenchState'
import type { AiMemoryChange } from './aiToolTypes'
import { isCoreMemoryAction, withoutTransientBrowserFrame } from './assistantToolMessages'
import { browserProgressMessage } from './browserProgressMessage'
export function useAssistantToolExecution(
    state: WorkbenchState,
    persistMessage: (conversationId: string, message: AIConversationMessage) => Promise<void>
) {
    const { executeAssistantToolsRef, continueAfterToolResultsRef, runToolCallRef, conversationsRef, setConversations } = state
    useEffect(() => {
        executeAssistantToolsRef.current = async (conversation, message) => {
            const toolCalls = resolveAssistantToolCalls(message.content, conversation)
            if (!toolCalls.length) return
            const results: Array<{ action: string, ok: boolean, message: string, memoryChange?: AiMemoryChange }> = []
            const executeToolCall = async (toolCall: typeof toolCalls[number]) => {
                const toolMessageId = crypto.randomUUID()
                const memoryAction = isCoreMemoryAction(toolCall.action)
                const hostTask = toolCall.action === 'run_host_task'
                let lastProgressPersistAt = 0
                let persistQueue = Promise.resolve()
                const queuePersist = (persistedMessage: AIConversationMessage) => {
                    persistQueue = persistQueue
                        .catch(() => undefined)
                        .then(() => persistMessage(conversation.id, persistedMessage))
                        .then(() => undefined)
                    return persistQueue
                }
                const browserHost = toolCall.action === 'browser_task' && toolCall.url
                    ? (() => { try { return new URL(toolCall.url).hostname } catch { return toolCall.url } })()
                    : null
                const request = conversation.messages.findLast(item => item.role === 'user')?.content ?? ''
                const openTerminal = /\b(open|show|launch)\b.{0,40}\b(terminal|console|shell)\b/i.test(request)
                const startedAt = Date.now()
                let browserFirstInteractiveMs: number | undefined
                let runningMessage: AIConversationMessage = {
                    id: toolMessageId,
                    role: 'tool',
                    content: browserHost
                        ? `Browsing ${browserHost}…`
                        : hostTask ? 'Deploying Hanasand on Inspur…' : `Running ${toolCall.action}…`,
                    createdAt: new Date().toISOString(),
                    metadata: {
                        tool: toolCall.action,
                        toolState: 'running',
                        ...(toolCall.action === 'create_project' ? { projectName: toolCall.projectName, openTerminal, submittedAt: message.createdAt } : {}),
                        ...(toolCall.action === 'browser_task' ? { browserUrl: toolCall.url } : {}),
                    },
                }
                if (!memoryAction) {
                    updateConversationState(conversationsRef, setConversations, (prev) => prev.map((entry) => entry.id === conversation.id
                        ? { ...entry, updatedAt: new Date().toISOString(), messages: [...entry.messages, runningMessage] }
                        : entry))
                    void queuePersist(withoutTransientBrowserFrame(runningMessage))
                }
                const latestConversation = conversationsRef.current.find((entry) => entry.id === conversation.id) || conversation
                let result: Awaited<ReturnType<typeof runToolCallRef.current>>
                try {
                    result = await runToolCallRef.current(latestConversation, toolCall, (event) => {
                        if (toolCall.action === 'create_project' && typeof event.stage === 'string') {
                            const next = projectProgress(runningMessage, event.stage, event.vm)
                            if (next === runningMessage) return
                            runningMessage = next
                            updateConversationState(conversationsRef, setConversations, xs => xs.map(entry => entry.id !== conversation.id
                                ? entry : { ...entry, messages: entry.messages.map(item => item.id === toolMessageId ? next : item) }))
                            void queuePersist(next).catch(() => undefined)
                            return
                        }
                        if (hostTask) {
                            const message = typeof event.message === 'string' ? event.message : ''
                            const stage = typeof event.stage === 'string' ? event.stage : 'running'
                            const chunk = typeof event.text === 'string' ? event.text : ''
                            const previous = typeof runningMessage.metadata?.hostTaskOutput === 'string'
                                ? runningMessage.metadata.hostTaskOutput
                                : ''
                            const hostTaskOutput = `${previous}${chunk}`.slice(-4000)
                            runningMessage = {
                                ...runningMessage,
                                content: `Deploying Hanasand on Inspur… ${message || stage}\n\n${hostTaskOutput}`,
                                metadata: {
                                    ...runningMessage.metadata,
                                    hostTaskStage: stage,
                                    hostTaskOutput,
                                    toolTargetType: event.toolTargetType || 'host',
                                    toolTargetId: event.toolTargetId || 'inspur',
                                    toolTargetName: event.toolTargetName || 'Inspur',
                                    ...(Array.isArray(event.toolTargets) ? { toolTargets: event.toolTargets } : {}),
                                },
                            }
                            updateConversationState(conversationsRef, setConversations, xs => xs.map(entry => entry.id !== conversation.id
                                ? entry : { ...entry, updatedAt: new Date().toISOString(),
                                    messages: entry.messages.map(item => item.id === toolMessageId ? runningMessage : item) }))
                            const now = Date.now()
                            if (now - lastProgressPersistAt >= 1000) {
                                lastProgressPersistAt = now
                                void queuePersist(withoutTransientBrowserFrame(runningMessage))
                            }
                            return
                        }
                        if (['list_my_vms', 'list_hosts', 'inspect_host'].includes(toolCall.action)) {
                            runningMessage = {
                                ...runningMessage,
                                content: typeof event.toolDetail === 'string'
                                    ? `${toolCall.action}\n\n${event.toolDetail}`
                                    : `Running ${toolCall.action}…`,
                                metadata: {
                                    ...runningMessage.metadata,
                                    toolState: typeof event.toolState === 'string' ? event.toolState : 'running',
                                    ...(event.toolTargetType ? { toolTargetType: event.toolTargetType } : {}),
                                    ...(event.toolTargetId ? { toolTargetId: event.toolTargetId } : {}),
                                    ...(event.toolTargetName ? { toolTargetName: event.toolTargetName } : {}),
                                    ...(Array.isArray(event.toolTargets) ? { toolTargets: event.toolTargets } : {}),
                                },
                            }
                            updateConversationState(conversationsRef, setConversations, xs => xs.map(entry => entry.id !== conversation.id
                                ? entry : { ...entry, updatedAt: new Date().toISOString(),
                                    messages: entry.messages.map(item => item.id === toolMessageId ? runningMessage : item) }))
                            void queuePersist(withoutTransientBrowserFrame(runningMessage))
                            return
                        }
                        if (toolCall.action !== 'browser_task') return
                        const update = browserProgressMessage(runningMessage, event, startedAt, browserFirstInteractiveMs)
                        browserFirstInteractiveMs = update.firstInteractiveMs
                        runningMessage = update.message
                        updateConversationState(conversationsRef, setConversations, (prev) => prev.map((entry) => entry.id === conversation.id
                            ? { ...entry, updatedAt: new Date().toISOString(), messages: entry.messages.map((item) => item.id === toolMessageId ? runningMessage : item) }
                            : entry))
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
                        ...conversationsRef.current.find(c => c.id === conversation.id)?.messages.find(m => m.id === toolMessageId)?.metadata,
                        ...(result.projectVm ? { projectVm: result.projectVm, openTerminal, projectTrace: result.projectTrace, projectCompletedAt: Date.now() } : {}),
                        toolState: result.ok ? 'completed' : 'error',
                        ...(memoryAction ? { memoryAction: true } : {}),
                        ...(result.memoryChange ? { memoryChange: result.memoryChange } : {}),
                        ...(result.artifacts ? { artifacts: result.artifacts } : {}),
                        toolDurationMs: Math.max(0, Date.now() - startedAt),
                        ...(browserFirstInteractiveMs !== undefined ? { browserFirstInteractiveMs } : {}),
                    },
                }
                updateConversationState(conversationsRef, setConversations, (prev) => prev.map((entry) => {
                    if (entry.id !== conversation.id) return entry
                    const existing = entry.messages.some((item) => item.id === toolMessageId)
                    return { ...entry, updatedAt: new Date().toISOString(), messages: existing
                        ? entry.messages.map((item) => item.id === toolMessageId ? toolMessage : item)
                        : [...entry.messages, toolMessage] }
                }))
                void queuePersist(withoutTransientBrowserFrame(toolMessage))
                results.push({ action: toolCall.action, ok: result.ok, message: result.message,
                    ...(result.memoryChange ? { memoryChange: result.memoryChange } : {}) })
                return toolMessage
            }
            if (toolCalls.length > 1 && toolCalls.every((toolCall) => toolCall.action === 'browser_task')) {
                const batchStartedAt = Date.now()
                const browserMessages = await Promise.all(toolCalls.map(executeToolCall))
                const batchDurationMs = Date.now() - batchStartedAt
                for (const browserMessage of browserMessages) {
                    if (!browserMessage) continue
                    const measured = { ...browserMessage, metadata: { ...browserMessage.metadata, browserBatchDurationMs: batchDurationMs } }
                    updateConversationState(conversationsRef, setConversations, previous => previous.map(entry => entry.id !== conversation.id
                        ? entry : { ...entry, messages: entry.messages.map(item => item.id === measured.id ? measured : item) }))
                    await persistMessage(conversation.id, withoutTransientBrowserFrame(measured))
                }
            } else {
                for (const toolCall of toolCalls) await executeToolCall(toolCall)
            }
            if (toolCalls.length === 1 && toolCalls[0].action === 'create_project') {
                state.drainQueuedPromptsRef.current(conversation.id)
                return
            }
            const memoryOnly = toolCalls.every((call) => call.action === 'remember_user_fact' || call.action === 'forget_user_fact')
            const changes = results.flatMap((result) => result.memoryChange ? [result.memoryChange] : [])
            if (memoryOnly && results.every((result) => result.ok) && changes.length) {
                const updated: AIConversationMessage = { ...message, metadata: { ...message.metadata, memoryChanges: changes } }
                updateConversationState(conversationsRef, setConversations, (previous) => previous.map((entry) => {
                    if (entry.id !== conversation.id) return entry
                    return { ...entry, messages: entry.messages.map((item) => item.id === message.id ? updated : item) }
                }))
                await persistMessage(conversation.id, updated)
            } else {
                await continueAfterToolResultsRef.current(conversation.id, results)
            }
        }
    }, [continueAfterToolResultsRef, conversationsRef, executeAssistantToolsRef, persistMessage, runToolCallRef, setConversations])
}
