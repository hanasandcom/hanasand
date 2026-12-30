import { useCallback, useEffect, useRef, useState } from 'react'
import { dedupeItems, mergeIncidentFeedItems, type IncidentFeed } from './incidentFeed'
import { HOMEPAGE_ACTIVITY_CACHE_KEY, HOMEPAGE_ACTIVITY_CACHE_SIZE, LEGACY_HOMEPAGE_ACTIVITY_CACHE_KEY, feedAfterFailedInitialCheck, restoreCachedActivity, serializeCachedActivity } from './homepageActivityFeedState'
import { requestIncidents } from './requestIncidents'

const PAGE_SIZE = 10
const REFRESH_MS = 15_000

export function useHomepageActivityFeed(initialFeed: IncidentFeed) {
    const [feed, setFeed] = useState(initialFeed)
    const [items, setItems] = useState(() => dedupeItems(initialFeed.items))
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
    const [nextOffset, setNextOffset] = useState<number | null>(() => initialFeed.page?.nextOffset ?? (initialFeed.items.length >= PAGE_SIZE ? initialFeed.items.length : null))
    const [loadingMore, setLoadingMore] = useState(false)
    const [refreshing, setRefreshing] = useState(false)
    const [error, setError] = useState('')
    const [cacheReady, setCacheReady] = useState(false)
    const sentinelRef = useRef<HTMLDivElement | null>(null)
    const viewportRef = useRef<HTMLDivElement | null>(null)
    const itemsRef = useRef(items)
    const busy = useRef(false)

    useEffect(() => {
        itemsRef.current = items
    }, [items])

    useEffect(() => {
        try {
            const cached = window.localStorage.getItem(HOMEPAGE_ACTIVITY_CACHE_KEY) || window.localStorage.getItem(LEGACY_HOMEPAGE_ACTIVITY_CACHE_KEY)
            if (!initialFeed.items.length && cached) {
                const restored = restoreCachedActivity(cached)
                if (restored) {
                    setFeed(restored.feed)
                    setItems(dedupeItems(restored.items))
                    setNextOffset(restored.nextOffset)
                }
            }
        } catch {
            // Storage can be unavailable or contain data from an older version.
        }
        setCacheReady(true)
    }, [initialFeed.items.length])

    useEffect(() => {
        if (!cacheReady || !items.length) return
        try {
            const cachedFeed = serializeCachedActivity(feed, items)
            window.localStorage.setItem(HOMEPAGE_ACTIVITY_CACHE_KEY, JSON.stringify(cachedFeed))
        } catch {
            // Storage quota and privacy settings must not interrupt the live feed.
        }
    }, [cacheReady, items, feed])

    const mergeFeed = useCallback((nextFeed: IncidentFeed, mode: 'replace' | 'append') => {
        if (mode === 'replace') setFeed(nextFeed)
        setItems((current) => mergeIncidentFeedItems(current, nextFeed.items, mode))
        if (mode === 'append' || itemsRef.current.length <= nextFeed.items.length) {
            setNextOffset(nextFeed.page?.nextOffset ?? null)
        }
    }, [])

    const fetchFeed = useCallback(async (offset = 0, limit = PAGE_SIZE) => {
        const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
        return requestIncidents(params)
    }, [])

    const refresh = useCallback(async () => {
        if (busy.current) return
        busy.current = true
        setRefreshing(true)
        try {
            const next = await fetchFeed(0, HOMEPAGE_ACTIVITY_CACHE_SIZE)
            mergeFeed(next, 'replace')
            setError('')
        } catch (reason) {
            if (itemsRef.current.length) {
                setFeed(current => ({ ...current, status: 'stale' }))
            } else {
                setError(activityErrorMessage(reason))
                setFeed((current) => feedAfterFailedInitialCheck(current, itemsRef.current))
            }
        } finally {
            busy.current = false
            setRefreshing(false)
        }
    }, [fetchFeed, mergeFeed])

    const loadMore = useCallback(async () => {
        if (loadingMore) return
        if (visibleCount < itemsRef.current.length) {
            setVisibleCount((current) => Math.min(current + PAGE_SIZE, itemsRef.current.length))
            return
        }
        if (nextOffset === null) return
        setLoadingMore(true)
        try {
            const next = await fetchFeed(nextOffset)
            mergeFeed(next, 'append')
            setVisibleCount((current) => current + PAGE_SIZE)
            setError('')
        } catch (reason) {
            if (!itemsRef.current.length) setError(activityErrorMessage(reason))
        } finally {
            setLoadingMore(false)
        }
    }, [fetchFeed, loadingMore, mergeFeed, nextOffset, visibleCount])

    useEffect(() => {
        if (initialFeed.status === 'checking' || initialFeed.status === 'unavailable') {
            void refresh()
        }
    }, [initialFeed.status, refresh])

    useEffect(() => {
        const panel = viewportRef.current
        if (!panel) return
        let visible = false
        const check = () => { if (visible && !document.hidden) void refresh() }
        const observer = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting
            check()
        })
        observer.observe(panel)
        const timer = window.setInterval(check, REFRESH_MS)
        document.addEventListener('visibilitychange', check)
        return () => {
            observer.disconnect()
            window.clearInterval(timer)
            document.removeEventListener('visibilitychange', check)
        }
    }, [refresh])

    useEffect(() => {
        const node = sentinelRef.current
        if (!node) return
        const observer = new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
                void loadMore()
            }
        }, { root: viewportRef.current, rootMargin: '160px 0px' })
        observer.observe(node)
        return () => observer.disconnect()
    }, [loadMore, items.length])

    return { feed, items, visibleCount, nextOffset, loadingMore, refreshing, error, sentinelRef, viewportRef, refresh, loadMore }
}

function activityErrorMessage(reason: unknown) {
    const message = reason instanceof Error ? reason.message : String(reason)
    const status = message.match(/\b(4\d\d|5\d\d)\b/)?.[1]
    if (status) return 'Activity is temporarily unavailable. Try again shortly.'
    return 'Activity could not be updated. Try again shortly.'
}
