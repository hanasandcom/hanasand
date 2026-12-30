'use client'

import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import type { IncidentFeed } from './incidentFeed'
import { HomepageActivityFeedView } from './homepageActivityFeedView'
import { useHomepageActivityFeed } from './useHomepageActivityFeed'
import { summarize } from './intelligence/summary'

export default function HomepageActivityFeed({ initialFeed }: { initialFeed: IncidentFeed }) {
    const activity = useHomepageActivityFeed(initialFeed)
    const [filter, select] = useState('')
    const recent = useMemo(() => activity.items.slice(0, 100), [activity.items])
    const actors = useMemo(() => summarize(recent, Date.parse(activity.feed.generatedAt) || 0).actors.slice(0, 5),
        [recent, activity.feed.generatedAt])
    const active = actors.some(([name]) => name === filter) ? filter : ''
    const visible = active ? recent.filter(item => item.actor.trim() === active) : activity.items.slice(0, activity.visibleCount)
    return <>
        <div className='grid min-w-0 gap-6'>
            <div>
                <h2 id='actors-title' className='text-3xl font-medium tracking-[-0.04em] md:text-4xl'>Ransomware claims</h2>
                <p className='mt-3 max-w-md leading-relaxed text-ui-muted'>
                    See which groups are naming companies on leak sites. A listing alone doesn’t confirm a breach.
                </p>
            </div>
            {actors.length > 0 && <div>
                <div className='mb-2 flex justify-between text-xs text-ui-muted'>
                    <span>Most active groups</span><span>Latest {recent.length} reports</span>
                </div>
                {actors.map(([name, count]) => (
                    <button key={name} type='button' aria-pressed={active === name} onClick={() => {
                        select(active === name ? '' : name)
                        activity.viewportRef.current?.scrollTo(0, 0)
                    }} className='group grid min-h-10 w-full grid-cols-[minmax(0,2fr)_3fr_2rem] items-center gap-3 text-left text-sm'>
                        <span className='truncate group-hover:underline group-aria-pressed:text-ui-danger'>{name}</span>
                        <span className='h-1.5 overflow-hidden rounded-full bg-ui-border/50'>
                            <span className='block h-full rounded-full bg-ui-danger/70 group-hover:bg-ui-danger
                                group-aria-pressed:bg-ui-danger'
                            style={{ width: count / actors[0][1] * 100 + '%' }} />
                        </span>
                        <span className='text-right tabular-nums'>{count}</span>
                    </button>
                ))}
            </div>}
            <form action='/ti' className='home-search flex items-center gap-3 rounded-full border px-4 py-1'>
                <Search size={16} className='text-ui-muted' />
                <input name='q' aria-label='Search threat intelligence' placeholder='Search a company or domain'
                    className='h-11 min-w-0 flex-1 bg-transparent text-sm outline-none' />
                <button type='submit' className='text-sm font-medium hover:underline'>Search</button>
            </form>
        </div>
        <div className='min-w-0'>
            {active && <button className='py-1 text-sm text-ui-muted hover:underline' onClick={() => select('')}>
                {active} · Show all groups ×
            </button>}
            <HomepageActivityFeedView {...activity} filtered={!!active} visibleItems={visible} onRefresh={() => void activity.refresh()}
                items={active ? visible : activity.items} nextOffset={active ? null : activity.nextOffset}
                visibleCount={active ? visible.length : activity.visibleCount} />
        </div>
    </>
}
