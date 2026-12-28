'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { aiClientRequest } from '@/utils/ai/client'
import type { PromptPortalItem, PromptPortalPublicState } from '@/utils/promptPortal/store'
import { comparePromptItems } from '@/utils/promptPortal/ordering'
import { promptThreadId } from '@/utils/promptPortal/threadId'
import { serializePromptContext } from '@/utils/promptPortal/context'
import { validatePromptImages } from './imageAttachments'
import { visionFile } from './fileContext'
import {
    promptImageCacheLifetimeMs,
    readCachedPromptImages,
    writeCachedPromptImages,
} from './promptImageCache'
import { createFileList, portalMessages } from './promptPortalMessages'

const emptyState: PromptPortalPublicState = { items: [] }

export function usePromptPortal(enabled: boolean, conversation: AIConversation | null) {
    const [state, setState] = useState(emptyState)
    const [priority, setPriority] = useState<'now' | 'next'>('next')
    const [files, setFiles] = useState<FileList | null>(null)
    const [filesExpireAt, setFilesExpireAt] = useState<number | null>(null)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const conversationId = conversation?.id || ''
    const filesRef = useRef<FileList | null>(null)
    const cacheReadId = useRef(0)
    const cacheWriteId = useRef(0)
    const cacheWriteQueue = useRef<Promise<unknown>>(Promise.resolve())
    const previousConversationId = useRef(conversationId)
    const threadId = conversationId ? promptThreadId(conversationId) : ''
    const pending = useMemo(() => state.items.filter(item => item.status === 'queued' || item.status === 'running').sort(comparePromptItems), [state.items])
    const queueOrder = useMemo(() => pending.filter(item => item.status === 'queued'), [pending])

    const setPromptFiles = useCallback((nextFiles: FileList | null) => {
        cacheReadId.current += 1
        filesRef.current = nextFiles
        setFiles(nextFiles)
        setFilesExpireAt(null)
        if (!conversationId) return
        const writeId = ++cacheWriteId.current
        const write = cacheWriteQueue.current.then(() => writeCachedPromptImages(conversationId, nextFiles))
        cacheWriteQueue.current = write.then(() => undefined, () => undefined)
        void write.then(expiresAt => {
            if (conversationId === conversation?.id && cacheWriteId.current === writeId) setFilesExpireAt(expiresAt)
        })
    }, [conversation?.id, conversationId])

    useEffect(() => {
        const priorConversationId = previousConversationId.current
        previousConversationId.current = conversationId
        const readId = ++cacheReadId.current
        const writeId = ++cacheWriteId.current
        if (!conversationId) {
            if (priorConversationId) {
                filesRef.current = null
                setFiles(null)
                setFilesExpireAt(null)
            }
            return
        }
        if (!priorConversationId && filesRef.current?.length) {
            const pendingFiles = filesRef.current
            const write = cacheWriteQueue.current.then(() => writeCachedPromptImages(conversationId, pendingFiles))
            cacheWriteQueue.current = write.then(() => undefined, () => undefined)
            void write.then(expiresAt => {
                if (cacheWriteId.current === writeId) setFilesExpireAt(expiresAt)
            })
            return
        }
        filesRef.current = null
        setFiles(null)
        setFilesExpireAt(null)
        void readCachedPromptImages(conversationId).then(cached => {
            if (cacheReadId.current !== readId) return
            if (!cached) return
            const restoredFiles = createFileList(cached.files)
            filesRef.current = restoredFiles
            setFiles(restoredFiles)
            setFilesExpireAt(cached.expiresAt)
        })
    }, [conversationId])

    useEffect(() => {
        if (!conversationId || !files?.length || !filesExpireAt) return
        const timeout = window.setTimeout(() => {
            if (conversationId !== conversation?.id) return
            setPromptFiles(null)
        }, Math.max(0, Math.min(promptImageCacheLifetimeMs, filesExpireAt - Date.now())))
        return () => window.clearTimeout(timeout)
    }, [conversation?.id, conversationId, files, filesExpireAt, setPromptFiles])
    const chatGPTConversation = useMemo(() => conversation ? {
        ...conversation,
        id: threadId,
        title: 'ChatGPT',
        activeModel: 'ChatGPT',
        preferredModel: 'ChatGPT',
        messages: state.items.slice().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)).flatMap(portalMessages),
    } : null, [conversation, state.items, threadId])

    const refresh = useCallback(async () => {
        if (!enabled || !conversationId) return
        const query = new URLSearchParams({ threadId, conversationId })
        const response = await aiClientRequest(`/prompt?${query}`, { cache: 'no-store' }).catch(() => null)
        const payload = await response?.json().catch(() => null)
        if (!response?.ok) return
        if (payload?.items) { setState(payload); setError('') }
    }, [conversationId, enabled, threadId])

    useEffect(() => {
        if (!enabled || !conversationId) return
        void refresh()
        const interval = window.setInterval(() => void refresh(), 4000)
        return () => window.clearInterval(interval)
    }, [conversationId, enabled, refresh])

    useEffect(() => {
        setState(emptyState)
        setError('')
    }, [conversationId])

    const submit = useCallback(async (prompt: string) => {
        setBusy(true)
        setError('')
        try { validatePromptImages(Array.from(files || []).filter(visionFile)) } catch (validationError) {
            setError(validationError instanceof Error ? validationError.message : 'Invalid image attachments.')
            setBusy(false)
            return false
        }
        const form = new FormData()
        form.set('prompt', prompt)
        form.set('conversationId', conversationId)
        form.set('threadId', threadId)
        form.set('priority', priority)
        form.set('context', JSON.stringify(serializePromptContext(conversation?.messages || [], chatGPTConversation?.messages || [])))
        Array.from(files || []).forEach(file => form.append('files', file))
        const response = await aiClientRequest('/prompt', { method: 'POST', body: form }).catch(() => null)
        const payload = await response?.json().catch(() => null)
        setBusy(false)
        if (!response?.ok) {
            setError(payload?.error?.message || payload?.error || 'Unable to send to ChatGPT.')
            return false
        }
        setPromptFiles(null)
        setState(payload)
        return true
    }, [chatGPTConversation, conversation, conversationId, files, priority, setPromptFiles, threadId])

    const mutate = useCallback(async (
        action: 'edit' | 'delete' | 'reorder' | 'prioritize',
        item: PromptPortalItem,
        extra: Record<string, unknown> = {},
    ) => {
        setBusy(true)
        setError('')
        const response = await aiClientRequest('/prompt', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ action, id: item.id, conversationId, threadId, ...extra }),
        }).catch(() => null)
        const payload = await response?.json().catch(() => null)
        setBusy(false)
        if (!response?.ok) {
            setError(payload?.error?.message || payload?.error || 'Unable to update the request.')
            return
        }
        setState(payload)
    }, [conversationId, threadId])

    const edit = useCallback((item: PromptPortalItem) => {
        const prompt = window.prompt('Edit request', item.prompt)
        if (prompt !== null) void mutate('edit', item, { prompt })
    }, [mutate])

    return {
        chatGPTConversation, items: state.items, error, busy, priority, setPriority,
        files, setFiles: setPromptFiles, pending, queueOrder, refresh, submit, mutate, edit,
    }
}
