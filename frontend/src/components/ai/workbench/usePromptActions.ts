import { useCallback, useRef } from 'react'
import { getCookie } from 'hanasand/cookies'
import { aiClientRequest } from '@/utils/ai/client'
import { buildWorkspaceContext, resolveModelName } from './helpers'
import { starterRequest } from './starterRequest'
import { buildPromptMessages } from './promptMessageBuilder'
import { promptImageTransfer } from './imageAttachments'
import { getAiDeviceContext } from './browserSessionContext'
import { fetchPromptUserContext } from './promptUserContext'
import { handoffDraftPrompt } from './handoffDraftPrompt'
import { promoteDraftOnce } from './conversationDraftStorage'
import { toConversationPayload, updateConversationState } from './conversationModel'
import { useToolResultContinuation } from './useToolResultContinuation'
import type { WorkbenchState } from './useWorkbenchState'
import { stillSilent, type RecoverableStaleTurn } from './staleTurnRecovery'
import { appendPromptTurn, buildPromptSocketRequest, createPromptTurnMessages } from './promptTurnMessages'
import { enqueuePrompt, hasPendingWork, usePromptQueueActions } from './usePromptQueueActions'
import { usePromptModelActions } from './usePromptModelActions'
import type { QueuedPrompt } from './promptQueue'
export function usePromptActions(
    state: WorkbenchState,
    activeConversation: AIConversation | null,
    patchConversation: (id: string, patch: Partial<AIConversation>) => Promise<void>,
    persistMessage: (conversationId: string, message: AIConversationMessage) => Promise<void>
) {
    const {
        composer, setComposer, clients, socketRef, setConversations, conversationsRef,
        importedRepos, setStatusNotice, originatingTurnIdsRef,
        pendingConversationDraft, setPendingConversationDraft, continueAfterToolResultsRef,
        queuedPromptsByConversation, setQueuedPromptsByConversation,
    } = state
    const sendingRef = useRef(false)
    const draftPromotionsRef = useRef(new Map<string, Promise<void>>())
    const continueAfterToolResults = useToolResultContinuation(state, persistMessage)
    continueAfterToolResultsRef.current = continueAfterToolResults
    const modelActions = usePromptModelActions(activeConversation, patchConversation)
    const sendPrompt = useCallback(async (
        contextMessages: AIConversationMessage[] = activeConversation?.messages || [],
        files: FileList | File[] | null = null,
        onSubmitted?: () => void,
        recovery?: RecoverableStaleTurn,
        queuedSubmission?: QueuedPrompt,
    ) => {
        const prompt = (queuedSubmission?.prompt || recovery?.userMessage.content || composer).trim()
        const promptFiles = queuedSubmission?.files || files
        if ((!prompt && !promptFiles?.length) || !activeConversation) return
        if (activeConversation.collaboration?.role === 'reviewer') return
        const socket = socketRef.current
        const resolvedModel = resolveModelName(activeConversation, clients)
        const offline = !state.isConnected || state.isSessionRecoveryPending || !clients.length ||
            state.modelAvailability?.state === 'starting' || state.modelAvailability?.state === 'unavailable'
        if (!queuedSubmission && !recovery && (offline || !resolvedModel || socket?.readyState !== WebSocket.OPEN ||
            sendingRef.current || hasPendingWork(activeConversation) || queuedPromptsByConversation[activeConversation.id]?.length)) {
            enqueuePrompt(state, activeConversation, prompt, promptFiles, onSubmitted)
            return
        }
        if (offline || sendingRef.current || !socket || socket.readyState !== WebSocket.OPEN || !resolvedModel) return
        if (hasPendingWork(activeConversation) && !recovery) return
        const messageId = recovery?.userMessage.id || queuedSubmission?.id || crypto.randomUUID()
        const transfer = promptImageTransfer(socket, activeConversation.id, messageId)
        sendingRef.current = true
        try {
            const hasCurrentSession = Boolean(getCookie('id') && getCookie('access_token'))
            const { imageDataUrls, uploadedFiles } = await transfer.prepare(promptFiles, state.isAuthenticated && hasCurrentSession)
            const isDraft = pendingConversationDraft?.id === activeConversation.id
            const conversation = activeConversation
            const { userMessage, assistantMessage } = createPromptTurnMessages(
                conversation.id, prompt, resolvedModel, promptFiles, recovery, uploadedFiles)
            userMessage.id = messageId
            const direct = state.isAuthenticated && hasCurrentSession && !recovery && !promptFiles?.length && starterRequest(prompt)
            if (direct) {
                assistantMessage.pending = false
                assistantMessage.content = 'Setting up a new project and VM.'
            }
            const workspaceContext = buildWorkspaceContext(conversation,
                state.isAuthenticated && hasCurrentSession ? importedRepos : [])
            const currentPage = typeof window === 'undefined' ? null : {
                hostname: window.location.hostname,
                url: `${window.location.origin}${window.location.pathname}`,
            }
            const [accountContext, coreMemory] = await fetchPromptUserContext(hasCurrentSession && !direct, prompt)
            const deviceContext = await getAiDeviceContext()
            const model = clients.find(client => client.name === resolvedModel)
            const messages = buildPromptMessages({ conversation, contextMessages, isDraft, prompt, workspaceContext, currentPage,
                activeModel: model?.displayName || model?.modelId || resolvedModel, conversations: conversationsRef.current,
                hasAuthenticatedSession: state.isAuthenticated && hasCurrentSession,
                accountContext, coreMemory, deviceContext, imageDataUrls })
            if (queuedSubmission && state.activeConversationIdRef.current !== conversation.id) return
            if (recovery && !stillSilent(state, conversation.id, assistantMessage.id)) return
            const optimisticTitle = conversation.messages.length ? conversation.title : prompt.slice(0, 72)
            const optimisticConversation = {
                ...conversation, activeModel: resolvedModel, title: optimisticTitle, updatedAt: new Date().toISOString(),
                messages: appendPromptTurn(conversation.messages, userMessage, assistantMessage, Boolean(recovery)),
            }
            const publishPrompt = () => {
                if (direct) return
                originatingTurnIdsRef.current.add(assistantMessage.id)
                socket.send(JSON.stringify(buildPromptSocketRequest({
                    conversationId: conversation.id, assistantMessageId: assistantMessage.id,
                    userMessage, requestId: recovery?.requestId, clientName: resolvedModel, messages,
                    priority: state.isAuthenticated ? 'instant' : 'normal',
                })))
                transfer.published()
            }
            const nextConversations = conversationsRef.current.some((item) => item.id === conversation.id)
                ? conversationsRef.current.map((item) => item.id === conversation.id ? optimisticConversation : item)
                : [optimisticConversation, ...conversationsRef.current]
            const publishOptimisticConversation = () => {
                conversationsRef.current = nextConversations
                updateConversationState(conversationsRef, setConversations, () => nextConversations)
                if (!recovery && !queuedSubmission) setComposer('')
                onSubmitted?.()
                if (queuedSubmission) setQueuedPromptsByConversation((previous) => ({
                    ...previous,
                    [conversation.id]: (previous[conversation.id] || []).filter((item) => item.id !== queuedSubmission.id),
                }))
                if (isDraft) setPendingConversationDraft(optimisticConversation)
            }
            let promotion: Promise<void> | null = null
            try {
                if (isDraft) {
                    if (!state.isAuthenticated) {
                        publishPrompt()
                        publishOptimisticConversation()
                    } else promotion = handoffDraftPrompt(publishPrompt, publishOptimisticConversation, () => (
                        promoteDraftOnce(conversation.id, draftPromotionsRef.current, async () => {
                            const response = await aiClientRequest('/ai/conversations', {
                                method: 'POST',
                                body: JSON.stringify(toConversationPayload({
                                    ...optimisticConversation,
                                    title: optimisticTitle,
                                    activeModel: resolvedModel,
                                })),
                            })
                            if (!response.ok) throw new Error('Couldn’t save the new chat.')

                            // The model can answer before the conversation POST completes. Read the
                            // current ref after creation so that response events are included here.
                            const latestConversation = conversationsRef.current.find((item) => item.id === conversation.id)
                            for (const message of latestConversation?.messages || optimisticConversation.messages) {
                                const messageResponse = await aiClientRequest(`/ai/conversations/${conversation.id}/messages`, {
                                    method: 'PUT',
                                    body: JSON.stringify({
                                        id: message.id,
                                        role: message.role,
                                        content: message.content,
                                        pending: Boolean(message.pending),
                                        error: Boolean(message.error),
                                        modelName: message.modelName || null,
                                        metadata: message.metadata || {},
                                        createdAt: message.createdAt,
                                    }),
                                })
                                if (!messageResponse.ok) throw new Error('Chat history is still syncing.')
                            }
                        })
                    ))
                } else {
                    publishPrompt()
                    publishOptimisticConversation()
                }
            } catch {
                setStatusNotice('The chat connection closed before sending. Your message is saved locally.')
                return
            }
            if (direct) {
                await promotion
                if (isDraft) setPendingConversationDraft(null)
                else await Promise.all([persistMessage(conversation.id, userMessage), persistMessage(conversation.id, assistantMessage)])
                if (state.activeConversationIdRef.current !== conversation.id) return
                const projectName = 'sandbox-' + crypto.randomUUID().slice(0, 6)
                const payload = JSON.stringify({ action: 'create_project', projectName })
                await state.executeAssistantToolsRef.current(optimisticConversation, {
                    ...assistantMessage, content: '<hanasand-tool>' + payload + '</hanasand-tool>',
                })
                return
            }
            if (isDraft && state.isAuthenticated) {
                void promotion?.then(() => {
                    setPendingConversationDraft(null)
                }).catch((error) => {
                    const latestConversation = conversationsRef.current.find((item) => item.id === conversation.id)
                    if (latestConversation) setPendingConversationDraft(latestConversation)
                    setStatusNotice(error instanceof Error && error.message === 'Chat history is still syncing.'
                        ? 'Your message was sent, but chat history is still syncing. The draft is still here.'
                        : 'Your message was sent, but the chat could not be saved. The draft is still here.')
                })
            } else {
                void Promise.all([
                    patchConversation(conversation.id, { activeModel: resolvedModel, title: optimisticTitle }),
                    persistMessage(conversation.id, userMessage),
                    persistMessage(conversation.id, assistantMessage),
                ]).catch(() => {
                    setStatusNotice('Chat history is syncing slowly. The live response was still sent to the model.')
                })
            }
        } catch (error) {
            setStatusNotice(error instanceof Error ? error.message : 'Could not prepare this message.')
        } finally {
            sendingRef.current = false
            transfer.cancel()
        }
    }, [activeConversation, composer, clients, importedRepos, patchConversation, persistMessage, setComposer,
        setConversations, queuedPromptsByConversation, setQueuedPromptsByConversation, setStatusNotice,
        socketRef, conversationsRef, pendingConversationDraft,
        setPendingConversationDraft, state.isAuthenticated, state.isConnected, state.isSessionRecoveryPending, state.modelAvailability])

    const queueActions = usePromptQueueActions(state, activeConversation, sendPrompt)
    return { ...modelActions, sendPrompt, ...queueActions }
}

