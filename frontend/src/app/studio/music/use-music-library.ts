'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { MusicSection } from './music-navigation'
import type { Track } from './track-row'
import { readApiMessage } from './musicApiMessage'

export default function useMusicLibrary(section: MusicSection) {
    const [items, setItems] = useState<Track[]>([])
    const [categories, setCategories] = useState<string[]>([])
    const [customCategories, setCustomCategories] = useState<string[]>([])
    const [draftQuery, setDraftQuery] = useState('')
    const [categoryFilter, setCategoryFilter] = useState('')
    const [authRequired, setAuthRequired] = useState(false)
    const [refresh, setRefresh] = useState(0)
    const [loadError, setLoadError] = useState('')

    const loadItems = useCallback(async () => {
        setLoadError('')
        setAuthRequired(false)
        try {
            const response = await fetch(`/api/studio/music/items?bucket=${section}`, {
                cache: 'no-store',
            })
            const payload = await response.json()
            if (response.status === 401) setAuthRequired(true)
            if (!response.ok)
                throw new Error(readApiMessage(payload.error, 'Could not load this library.'))
            setItems(Array.isArray(payload.items) ? payload.items : [])
            const categoryResponse = await fetch('/api/studio/music/categories', {
                cache: 'no-store',
            })
            const categoryPayload = await categoryResponse.json()
            if (categoryResponse.ok) {
                setCategories(Array.isArray(categoryPayload.categories) ? categoryPayload.categories : [])
                setCustomCategories(
                    Array.isArray(categoryPayload.customCategories)
                        ? categoryPayload.customCategories
                        : [],
                )
            }
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : 'Could not load this library.')
        }
    }, [section])

    useEffect(() => {
        void loadItems()
    }, [loadItems, refresh])

    async function mutate(
        track: Track,
        action: 'archive' | 'restore' | 'move',
        destination?: 'music' | 'effects',
    ) {
        try {
            const response = await fetch(`/api/studio/music/items/${track.bucket}/${track.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ action, ...(destination ? { destination } : {}) }),
            })
            const result = await response.json()
            if (response.status === 401) setAuthRequired(true)
            if (!response.ok)
                throw new Error(readApiMessage(result.error, 'Could not update track.'))
            setRefresh(value => value + 1)
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : 'Could not update track.')
        }
    }

    async function saveDraft(
        track: Track,
        title: string,
        prompt: string,
        selectedCategories: string[],
    ) {
        try {
            const response = await fetch(
                `/api/studio/music/items/drafts/${encodeURIComponent(track.id)}`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ action: 'edit', title, prompt, categories: selectedCategories }),
                },
            )
            const result = await response.json()
            if (response.status === 401) setAuthRequired(true)
            if (!response.ok) throw new Error(readApiMessage(result.error, 'Could not save draft.'))
            setRefresh(value => value + 1)
            return true
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : 'Could not save draft.')
            return false
        }
    }

    async function createCategory(label: string) {
        return updateCategory({ action: 'create', label })
    }

    async function deleteCategory(label: string) {
        const success = await updateCategory({ action: 'delete', label })
        if (success) setCategoryFilter(current => (current === label ? '' : current))
    }

    async function updateCategory(body: { action: 'create' | 'delete'; label: string }) {
        try {
            const response = await fetch('/api/studio/music/categories', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            })
            const result = body.action === 'create' ? await response.json() : null
            if (!response.ok)
                throw new Error(readApiMessage(result?.error, 'Could not update category.'))
            setRefresh(value => value + 1)
            return true
        } catch (error) {
            setLoadError(error instanceof Error ? error.message : 'Could not update category.')
            return false
        }
    }

    const visibleItems = useMemo(
        () =>
            items.filter(track => {
                const nameMatches =
                    section !== 'drafts' ||
                    !draftQuery.trim() ||
                    track.title.toLocaleLowerCase().includes(draftQuery.trim().toLocaleLowerCase())
                const categoryMatches =
                    section !== 'drafts' ||
                    !categoryFilter ||
                    track.categories?.some(
                        category => category.toLocaleLowerCase() === categoryFilter.toLocaleLowerCase(),
                    )
                return nameMatches && categoryMatches
            }),
        [items, section, draftQuery, categoryFilter],
    )

    return {
        items: visibleItems,
        categories,
        customCategories,
        draftQuery,
        setDraftQuery,
        categoryFilter,
        setCategoryFilter,
        authRequired,
        setAuthRequired,
        loadError,
        loadItems,
        mutate,
        saveDraft,
        createCategory,
        deleteCategory,
        refreshItems: () => setRefresh(value => value + 1),
    }
}
