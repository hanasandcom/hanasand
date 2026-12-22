import { dedupeItems, normalizeIncidentFeed, type IncidentFeed, type IncidentFeedItem } from './incidentFeed'

export const HOMEPAGE_ACTIVITY_CACHE_KEY = 'hanasand-home-incidents-v1'
export const LEGACY_HOMEPAGE_ACTIVITY_CACHE_KEY = 'hanasand-home-exposure-queue-v1'
export const HOMEPAGE_ACTIVITY_CACHE_SIZE = 100

export type CachedActivityState = {
    feed: IncidentFeed
    items: IncidentFeedItem[]
    nextOffset: number | null
}

export function feedAfterFailedInitialCheck(feed: IncidentFeed, persistedItems: IncidentFeedItem[]) {
    if (feed.status !== 'checking' || persistedItems.length) return feed
    return { ...feed, status: 'unavailable' }
}

export function restoreCachedActivity(raw: string): CachedActivityState | null {
    const saved = normalizeIncidentFeed(JSON.parse(raw))
    if (!saved.items.length) return null

    const items = dedupeItems(saved.items).slice(0, HOMEPAGE_ACTIVITY_CACHE_SIZE)
    const total = saved.page?.total ?? saved.counts?.total
    const hasMore = typeof total === 'number'
        ? total > items.length
        : typeof saved.page?.hasMore === 'boolean'
            ? saved.page.hasMore
            : typeof saved.page?.nextOffset === 'number' || items.length >= HOMEPAGE_ACTIVITY_CACHE_SIZE
    const nextOffset = hasMore ? items.length : null
    return {
        feed: {
            ...saved,
            status: 'stale',
            page: { ...saved.page, limit: HOMEPAGE_ACTIVITY_CACHE_SIZE, offset: 0, total, nextOffset, hasMore },
        },
        items,
        nextOffset,
    }
}

export function serializeCachedActivity(feed: IncidentFeed, items: IncidentFeedItem[]) {
    const cachedItems = items.slice(0, HOMEPAGE_ACTIVITY_CACHE_SIZE)
    const total = feed.page?.total ?? feed.counts?.total
    const hasMore = typeof total === 'number'
        ? total > cachedItems.length
        : typeof feed.page?.hasMore === 'boolean'
            ? feed.page.hasMore
            : typeof feed.page?.nextOffset === 'number'
    return {
        ...feed,
        status: feed.status === 'live' ? 'stale' : feed.status,
        page: {
            ...feed.page,
            limit: HOMEPAGE_ACTIVITY_CACHE_SIZE,
            offset: 0,
            total,
            nextOffset: hasMore ? cachedItems.length : null,
            hasMore,
        },
        items: cachedItems,
    }
}
