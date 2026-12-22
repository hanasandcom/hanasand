import { useEffect, useRef, useState } from 'react'
import { authorizedWatchlistItems, loadActors, loadCases, watchlistItems } from './searchData'
import type { SearchItem } from './types'

export function useSearchData(open: boolean, token: boolean, query: string) {
    const [cases, setCases] = useState<SearchItem[]>([])
    const [actors, setActors] = useState<SearchItem[]>([])
    const [savedSearches, setSavedSearches] = useState<SearchItem[]>([])
    const [watchTerms, setWatchTerms] = useState<SearchItem[]>([])
    const [resolvedQuery, setResolvedQuery] = useState('')
    const loading = open && query.length >= 2 && resolvedQuery !== query
    const [casesLoading, setCasesLoading] = useState(false)
    const casesLoadedAt = useRef(0)

    useEffect(() => {
        if (!token) setWatchTerms([])
        if (!open) return
        try {
            const stored = JSON.parse(window.localStorage.getItem('hanasand:ti:saved-searches') || '[]')
            setSavedSearches(Array.isArray(stored)
                ? stored
                    .filter((item): item is { query: string } => Boolean(item && typeof item.query === 'string'))
                    .map(item => ({
                        id: `saved:${item.query}`,
                        title: item.query,
                        detail: 'Saved search',
                        href: `/ti/${encodeURIComponent(item.query)}`,
                    }))
                : [])
        } catch {
            setSavedSearches([])
        }
        if (!token) return
        const controller = new AbortController()
        fetch('/api/findings/watchlists', { cache: 'no-store', signal: controller.signal })
            .then(response => response.ok ? response.json() : null)
            .then(payload => {
                if (!controller.signal.aborted) setWatchTerms(authorizedWatchlistItems(token, watchlistItems(payload)))
            })
            .catch(() => {
                if (!controller.signal.aborted) setWatchTerms([])
            })
        return () => controller.abort()
    }, [open, token])

    useEffect(() => {
        if (!open || !token) {
            casesLoadedAt.current = 0
            setCases([])
            setCasesLoading(false)
            return
        }
        if (casesLoadedAt.current) return
        const controller = new AbortController()
        setCasesLoading(true)
        loadCases(AbortSignal.any([controller.signal, AbortSignal.timeout(3000)])).then(items => {
            if (controller.signal.aborted) return
            setCases(items)
            casesLoadedAt.current = Date.now()
        }).catch(() => {
            if (!controller.signal.aborted) setCases([])
        }).finally(() => {
            if (!controller.signal.aborted) setCasesLoading(false)
        })
        return () => controller.abort()
    }, [open, token])

    useEffect(() => {
        if (!open || query.length < 2) {
            setActors([])
            setResolvedQuery('')
            return
        }
        const controller = new AbortController()
        setResolvedQuery('')
        const timer = window.setTimeout(async () => {
            try {
                const items = await loadActors(query, AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]))
                if (!controller.signal.aborted) setActors(items)
            } catch {
                if (!controller.signal.aborted) setActors([])
            } finally {
                if (!controller.signal.aborted) setResolvedQuery(query)
            }
        }, 220)
        return () => {
            window.clearTimeout(timer)
            controller.abort()
        }
    }, [open, query])

    return { cases, actors: loading ? [] : actors, savedSearches,
        watchTerms: authorizedWatchlistItems(token, watchTerms), loading, casesLoading }
}
