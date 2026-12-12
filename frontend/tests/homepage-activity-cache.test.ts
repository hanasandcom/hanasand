import { expect, test } from 'bun:test'
import { restoreCachedActivity, serializeCachedActivity } from '@/app/homepageActivityFeedState'
import type { IncidentFeed } from '@/app/incidentFeed'

function feed(items: IncidentFeed['items'], status: IncidentFeed['status'] = 'live'): IncidentFeed {
    return { generatedAt: '2026-10-16T10:00:00.000Z', status, items, counts: { total: items.length } }
}

function item(id: string): IncidentFeed['items'][number] {
    return { id, actor: 'Actor', company: 'Company', claimedData: 'Data', claimedDataSize: 'Small', status: 'unverified' }
}

test('homepage cache stores bounded stale rows and restores page state', () => {
    const items = Array.from({ length: 120 }, (_, index) => item(`item-${index}`))
    const serialized = serializeCachedActivity(feed(items), items)
    expect(serialized.items).toHaveLength(100)
    expect(serialized.status).toBe('stale')
    expect(serialized.page).toMatchObject({ limit: 100, offset: 0, total: 120, nextOffset: 100, hasMore: true })

    const restored = restoreCachedActivity(JSON.stringify(serialized))
    expect(restored?.items.map(({ id }) => id)).toEqual(items.slice(0, 100).map(({ id }) => id))
    expect(restored?.feed.status).toBe('stale')
    expect(restored?.nextOffset).toBe(100)
})

test('homepage cache keeps explicit exhaustion and ignores empty cache payloads', () => {
    const saved = serializeCachedActivity(feed([item('last')]), [item('last')])
    expect(saved.page).toMatchObject({ total: 1, nextOffset: null, hasMore: false })
    expect(restoreCachedActivity(JSON.stringify(saved))?.nextOffset).toBeNull()
    expect(restoreCachedActivity(JSON.stringify(feed([])))).toBeNull()
})
