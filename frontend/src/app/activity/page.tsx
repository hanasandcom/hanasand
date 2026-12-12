import type { Metadata } from 'next'
import { fetchSharedIncidentFeed } from '@/utils/dwm/sharedIncidentFeed'
import { buildRouteMetadata } from '../seo'
import ActivityClient from './activityClient'
import { incidentFeedFallback, normalizeIncidentFeed, type IncidentFeed } from '../incidentFeed'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = buildRouteMetadata({
    title: 'Activity',
    description: 'Fullscreen incident activity with filters for actor, company, data mentioned, and dates.',
    path: '/activity',
    keywords: ['hanasand activity', 'company incident activity', 'dark web activity filters'],
})

export default async function ActivityPage() {
    const initialFeed = await loadIncidentFeed()
    return <ActivityClient initialFeed={initialFeed} />
}

async function loadIncidentFeed(): Promise<IncidentFeed> {
    try {
        const response = await fetchSharedIncidentFeed(new URLSearchParams({ limit: '50', offset: '0' }), { timeoutMs: 8000 })
        if (!response.ok) return incidentFeedFallback('unavailable', 50)
        return normalizeIncidentFeed(await response.json())
    } catch {
        return incidentFeedFallback('unavailable', 50)
    }
}
