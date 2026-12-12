'use client'

import { useMemo } from 'react'
import type { IncidentFeed } from './incidentFeed'
import { HomepageActivityFeedView } from './homepageActivityFeedView'
import { useHomepageActivityFeed } from './useHomepageActivityFeed'

type Props = {
    initialFeed: IncidentFeed
}

export default function HomepageActivityFeed({ initialFeed }: Props) {
    const activity = useHomepageActivityFeed(initialFeed)
    const visibleItems = useMemo(() => activity.items.slice(0, activity.visibleCount), [activity.items, activity.visibleCount])
    const total = activity.feed.page?.total ?? activity.feed.counts?.total ?? activity.items.length

    return (
        <HomepageActivityFeedView
            feed={activity.feed}
            items={activity.items}
            visibleItems={visibleItems}
            total={total}
            loadingMore={activity.loadingMore}
            refreshing={activity.refreshing}
            error={activity.error}
            visibleCount={activity.visibleCount}
            nextOffset={activity.nextOffset}
            sentinelRef={activity.sentinelRef}
            viewportRef={activity.viewportRef}
            onRefresh={() => void activity.refresh()}
        />
    )
}
