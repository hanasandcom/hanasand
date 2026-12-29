'use client'

import { useCallback, useRef } from 'react'
import { aiClientRequest } from '@/utils/ai/client'
import { conversationPatch } from './conversationUpdate'

type UseConversationActionsProps = {
    conversations: AIConversation[]
    isAuthenticated: boolean
    resolvedActiveConversationId: string | null
    setConversations: React.Dispatch<React.SetStateAction<AIConversation[]>>
    setActiveConversationId: React.Dispatch<React.SetStateAction<string | null>>
    setStatusNotice: React.Dispatch<React.SetStateAction<string | null>>
    createConversationFallback: () => Promise<void>
}

export function useConversationActions({
    conversations,
    isAuthenticated,
    resolvedActiveConversationId,
    setConversations,
    setActiveConversationId,
    setStatusNotice,
    createConversationFallback,
}: UseConversationActionsProps) {
    const updateLocalConversation = useCallback((id: string, patch: Partial<AIConversation>) => {
        setConversations((prev) => prev.map((conversation) => conversation.id === id
            ? {
                ...conversation,
                ...patch,
                title: typeof patch.title === 'string' && patch.title.trim() ? patch.title.trim() : conversation.title,
                workspaceMeta: patch.workspaceMeta || conversation.workspaceMeta,
                shareIds: patch.shareIds || conversation.shareIds,
                updatedAt: new Date().toISOString(),
            }
            : conversation))
    }, [setConversations])

    const replaceConversation = useCallback((nextConversation: AIConversation) => {
        setConversations((prev) => {
            const existing = prev.find((conversation) => conversation.id === nextConversation.id)
            if (!existing) {
                return [nextConversation, ...prev]
            }

            return prev.map((conversation) => conversation.id === nextConversation.id
                ? {
                    ...conversation,
                    ...nextConversation,
                    messages: nextConversation.messages || conversation.messages,
                    metrics: nextConversation.metrics || conversation.metrics,
                    collaboration: nextConversation.collaboration || conversation.collaboration,
                }
                : conversation)
        })
    }, [setConversations])

    const changes = useRef(new Map<string, Promise<void>>())
    const patchConversation = useCallback(async (id: string, patch: Partial<AIConversation>) => {
        updateLocalConversation(id, patch)

        if (!isAuthenticated) {
            return
        }

        setStatusNotice(null)
        const change = (changes.current.get(id) || Promise.resolve()).then(() => aiClientRequest(`/ai/conversations/${id}`, {
            method: 'PUT',
            body: JSON.stringify(conversationPatch(id, patch)),
        })).then((response) => {
            if (!response.ok) {
                throw new Error('Unable to save conversation changes.')
            }
        }).catch((error) => {
            setStatusNotice(error instanceof Error ? error.message : 'Unable to save conversation changes.')
        })
        changes.current.set(id, change)
        await change
        if (changes.current.get(id) === change) changes.current.delete(id)
    }, [isAuthenticated, setStatusNotice, updateLocalConversation])

    const renameConversation = useCallback(async (id: string, title: string) => {
        const nextTitle = title.trim() || 'New chat'
        await patchConversation(id, { title: nextTitle })
    }, [patchConversation])

    const archiveConversation = useCallback(async (id: string, archived: boolean, batch = [id]) => {
        await patchConversation(id, { archivedAt: archived ? new Date().toISOString() : null })
        if (archived && resolvedActiveConversationId === id) {
            const nextConversation = conversations.find((conversation) => !batch.includes(conversation.id) && !conversation.archivedAt)
            if (nextConversation) {
                setActiveConversationId(nextConversation.id)
            } else {
                await createConversationFallback()
            }
        }
    }, [conversations, createConversationFallback, patchConversation, resolvedActiveConversationId, setActiveConversationId])

    const deleteConversation = useCallback(async (id: string, batch = [id]) => {
        const existing = conversations.find((conversation) => conversation.id === id)
        if (!existing) {
            return
        }

        setConversations((prev) => prev.filter((conversation) => conversation.id !== id))
        if (resolvedActiveConversationId === id) {
            const nextConversation = conversations.find((conversation) => !batch.includes(conversation.id) && !conversation.archivedAt)
                || conversations.find((conversation) => !batch.includes(conversation.id))
                || null
            setActiveConversationId(nextConversation?.id || null)
        }

        if (!isAuthenticated) {
            return
        }

        try {
            setStatusNotice(null)
            const response = await aiClientRequest(`/ai/conversations/${id}`, {
                method: 'DELETE',
            })
            if (!response.ok) {
                throw new Error('Unable to delete the conversation.')
            }
        } catch (error) {
            setConversations((prev) => [existing, ...prev])
            setActiveConversationId(id)
            setStatusNotice(error instanceof Error ? error.message : 'Unable to delete the conversation.')
        }
    }, [conversations, isAuthenticated, resolvedActiveConversationId, setActiveConversationId, setConversations, setStatusNotice])

    const writes = useRef(new Map<string, Promise<void>>())
    const failures = useRef(new Set<string>())
    const persistMessage = useCallback(async (conversationId: string, message: AIConversationMessage) => {
        if (!isAuthenticated) return
        const key = conversationId + '/' + message.id
        const notice = 'Couldn’t save chat history. Keep this tab open and check your connection.'
        const body = JSON.stringify({
            id: message.id, role: message.role, content: message.content,
            pending: Boolean(message.pending), error: Boolean(message.error),
            modelName: message.modelName || null, metadata: message.metadata || {}, createdAt: message.createdAt,
        })
        const save = async () => {
            for (let attempt = 0; attempt < 3; attempt++) {
                if (attempt) await new Promise(resolve => setTimeout(resolve, attempt * 750))
                const response = await aiClientRequest(`/ai/conversations/${conversationId}/messages`, {
                    method: 'PUT', body, signal: AbortSignal.timeout(10000),
                }).catch(() => null)
                if (response?.ok) {
                    if (failures.current.delete(key) && !failures.current.size) {
                        setStatusNotice(current => current === notice ? null : current)
                    }
                    return
                }
                if (response && response.status < 500 && ![408, 429].includes(response.status)) break
            }
            failures.current.add(key)
            setStatusNotice(notice)
        }
        // A retry of a progress checkpoint must never overwrite a completed answer.
        const write = (writes.current.get(key) || Promise.resolve()).then(save)
        writes.current.set(key, write)
        await write
        if (writes.current.get(key) === write) writes.current.delete(key)
    }, [isAuthenticated, setStatusNotice])

    return {
        updateLocalConversation,
        replaceConversation,
        patchConversation,
        renameConversation,
        archiveConversation,
        deleteConversation,
        persistMessage,
    }
}
