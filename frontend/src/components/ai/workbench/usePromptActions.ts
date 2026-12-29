import {saveBeforeDispatch} from './durablePrompt'
import { promptTitle } from '@/utils/ai/conversationTitle'
import { useCallback, useRef, useState } from 'react'
import { getCookie } from 'hanasand/cookies'
import { aiClientRequest } from '@/utils/ai/client'
import { resolveModelName } from './helpers'
import { promptImageTransfer } from './imageAttachments'
import type { AttachmentProgressState } from './attachmentReaders'
import { preparePromptMessages } from './preparePromptMessages'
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
    state: WorkbenchState, activeConversation: AIConversation | null,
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
    const [attachmentProgress, setAttachmentProgress] = useState<AttachmentProgressState | null>(null)
    const uploadControllerRef = useRef<AbortController | null>(null)
    const draftPromotionsRef = useRef(new Map<string, Promise<void>>())
    const continueAfterToolResults = useToolResultContinuation(state, persistMessage)
    continueAfterToolResultsRef.current = continueAfterToolResults
    const modelActions = usePromptModelActions(activeConversation, patchConversation)
    const sendPrompt = useCallback(async (
        contextMessages: AIConversationMessage[] = activeConversation?.messages || [],
        files: FileList | File[] | null = null,
        onSubmitted?: () => void,
        recovery?: RecoverableStaleTurn, queuedSubmission?: QueuedPrompt,
    ) => {
        const prompt = (queuedSubmission?.prompt || recovery?.userMessage.content || composer).trim()
        const promptFiles = queuedSubmission?.files || files
        if ((!prompt && !promptFiles?.length) || !activeConversation) return
        if (activeConversation.collaboration?.role === 'reviewer') return
        const socket = socketRef.current
        const resolvedModel = resolveModelName(activeConversation, clients)
        const offline = !state.isConnected || state.isSessionRecoveryPending || !clients.length ||
            state.modelAvailability?.state === 'starting' || state.modelAvailability?.state === 'unavailable'
        if (!queuedSubmission && !recovery && (state.isAuthenticated || offline || !resolvedModel || socket?.readyState !== WebSocket.OPEN ||
            sendingRef.current || hasPendingWork(activeConversation, state.currentUserId) || queuedPromptsByConversation[activeConversation.id]?.length)) {
            await enqueuePrompt(state, activeConversation, prompt, promptFiles, onSubmitted)
            return
        }
        if (offline || sendingRef.current || !socket || socket.readyState !== WebSocket.OPEN || !resolvedModel) return
        if (hasPendingWork(activeConversation, state.currentUserId) && !recovery) return
        const messageId = recovery?.userMessage.id || queuedSubmission?.id || crypto.randomUUID()
        const requestedAt = Date.now()
        const transfer = promptImageTransfer(socket, activeConversation.id, messageId)
        sendingRef.current = true
        try {
            const hasCurrentSession = Boolean(getCookie('id') && getCookie('access_token'))
            uploadControllerRef.current = new AbortController()
            const { signal } = uploadControllerRef.current
            const { imageDataUrls, uploadedFiles } = await transfer.prepare(promptFiles, state.isAuthenticated && hasCurrentSession,
                (loadedBytes, totalBytes) => setAttachmentProgress({ stage: 'uploading', loadedBytes, totalBytes }), signal)
            signal.throwIfAborted()
            if (uploadedFiles?.length) setAttachmentProgress({ stage: 'preparing' })
            const conversation = activeConversation, isDraft = pendingConversationDraft?.id === conversation.id
            const { userMessage, assistantMessage } = createPromptTurnMessages(conversation.id, prompt, resolvedModel,
                promptFiles, recovery, uploadedFiles)
            const durable=!!(state.isAuthenticated && queuedSubmission?.answerId)
            if(durable)assistantMessage.id=queuedSubmission!.answerId!
            Object.assign(userMessage, { id: messageId, authorId: recovery ? userMessage.authorId : state.currentUserId || undefined })
            if (!recovery && conversation.isGroup) assistantMessage.authorId = state.currentUserId || undefined
            const threadValue = queuedSubmission?.agentThread || recovery?.userMessage.metadata?.agentThread
            const agentThread = typeof threadValue === 'string' ? threadValue : undefined
            if (agentThread) for (const m of [userMessage, assistantMessage]) m.metadata = { ...m.metadata, agentThread }
            const simple = !agentThread && !recovery && !promptFiles?.length
            const prepared = await preparePromptMessages({ conversation, contextMessages, isDraft, prompt, files: promptFiles,
                imageDataUrls, uploadedFiles, agentThread, simple, importedRepos, isAuthenticated: state.isAuthenticated, hasCurrentSession,
                reading: { signal, report: setAttachmentProgress },
                resolvedModel, clients, conversations: conversationsRef.current })
            if (signal.aborted || (queuedSubmission && state.activeConversationIdRef.current !== conversation.id)) return
            if (recovery && !stillSilent(state, conversation.id, assistantMessage.id)) return
            const optimisticTitle = conversation.isGroup || conversation.messages.length || (conversation.title && conversation.title !== 'New chat') ? conversation.title : promptTitle(prompt, promptFiles?.[0]?.name)
            const optimistic = {
                ...conversation, activeModel: resolvedModel, title: optimisticTitle, updatedAt: new Date().toISOString(),
                messages: appendPromptTurn(durable?conversation.messages.filter(m=>m.id!==messageId && m.id!==assistantMessage.id):conversation.messages, userMessage, assistantMessage, Boolean(recovery)),
            }
            const publishPrompt = () => {
                assistantMessage.metadata = { ...assistantMessage.metadata, inferenceTiming: {
                    requestedAt, submittedAt: Date.now(), attachmentRetrievalMs: prepared.attachmentTimings.retrievalMs,
                    attachmentExtractionMs: prepared.attachmentTimings.extractionMs,
                } }
                originatingTurnIdsRef.current.add(assistantMessage.id)
                socket.send(JSON.stringify({...(durable || (recovery && state.isAuthenticated)?{durableSend:true}:{}),...buildPromptSocketRequest({
                    conversationId: conversation.id, assistantMessageId: assistantMessage.id,
                    userMessage, requestId: recovery?.requestId, clientName: resolvedModel, messages: prepared.messages,
                    priority: state.isAuthenticated ? 'instant' : 'normal',
                })}))
                transfer.published()
            }
            const nextConversations = conversationsRef.current.some((item) => item.id === conversation.id)
                ? conversationsRef.current.map((item) => item.id === conversation.id ? optimistic : item)
                : [optimistic, ...conversationsRef.current]
            const publishOptimisticConversation = () => {
                conversationsRef.current = nextConversations
                updateConversationState(conversationsRef, setConversations, () => nextConversations)
                if (!recovery && !queuedSubmission) setComposer('')
                onSubmitted?.()
                if (queuedSubmission && !durable) setQueuedPromptsByConversation((previous) => ({
                    ...previous,
                    [conversation.id]: (previous[conversation.id] || []).filter((item) => item.id !== queuedSubmission.id),
                }))
                if (isDraft) setPendingConversationDraft(optimistic)
            }
            if(durable){
                await saveBeforeDispatch(optimistic,userMessage,isDraft)
                if(signal.aborted || state.activeConversationIdRef.current!==conversation.id)return
                publishPrompt()
                publishOptimisticConversation()
                if(isDraft)setPendingConversationDraft(null)
                else void patchConversation(conversation.id,{activeModel:resolvedModel,title:optimisticTitle}).catch(()=>{})
                return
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
                                    ...optimistic, title: optimisticTitle, activeModel: resolvedModel,
                                })),
                            })
                            if (!response.ok) throw new Error('Couldn’t save the new chat.')
                            // The model can answer before the conversation POST completes. Read the
                            // current ref after creation so that response events are included here.
                            const latestConversation = conversationsRef.current.find((item) => item.id === conversation.id)
                            for (const message of latestConversation?.messages || optimistic.messages) {
                                const messageResponse = await aiClientRequest(`/ai/conversations/${conversation.id}/messages`, {
                                    method: 'PUT',
                                    body: JSON.stringify(message),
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
            if (isDraft && state.isAuthenticated) {
                void promotion?.then(() => {
                    if (state.pendingConversationDraftRef.current?.id === conversation.id) setPendingConversationDraft(null)
                }).catch((error) => {
                    const latestConversation = conversationsRef.current.find((item) => item.id === conversation.id)
                    if (latestConversation && state.pendingConversationDraftRef.current?.id === conversation.id) setPendingConversationDraft(latestConversation)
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
            if (!uploadControllerRef.current?.signal.aborted)
                setStatusNotice(error instanceof Error ? error.message : 'Could not prepare this message.')
        } finally {
            uploadControllerRef.current?.abort()
            setAttachmentProgress(null)
            uploadControllerRef.current = null
            sendingRef.current = false
            transfer.cancel()
        }
    }, [activeConversation, composer, clients, importedRepos, patchConversation, persistMessage, setComposer,
        setConversations, queuedPromptsByConversation, setQueuedPromptsByConversation, setStatusNotice,
        socketRef, conversationsRef, pendingConversationDraft, setPendingConversationDraft,
        state.isAuthenticated, state.isConnected, state.isSessionRecoveryPending, state.modelAvailability])
    const queueActions = usePromptQueueActions(state, activeConversation, sendPrompt)
    return { ...modelActions, sendPrompt, attachmentProgress,
        cancelUpload: () => uploadControllerRef.current?.abort(), ...queueActions }
}
