import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, CalendarDays, MapPin, Radio, RefreshCw } from 'lucide-react'
import { formatClaimTime, type IncidentFeed, type IncidentFeedItem } from './incidentFeed'

type FeedViewProps = {
    feed: IncidentFeed
    items: IncidentFeedItem[]
    visibleItems: IncidentFeedItem[]
    loadingMore: boolean
    refreshing: boolean
    error: string
    visibleCount: number
    nextOffset: number | null
    sentinelRef: React.RefObject<HTMLDivElement | null>
    viewportRef: React.RefObject<HTMLDivElement | null>
    onRefresh: () => void
}

export function HomepageActivityFeedView(props: FeedViewProps) {
    const { feed, items, visibleItems, loadingMore, refreshing, error,
        visibleCount, nextOffset, sentinelRef, viewportRef, onRefresh } = props
    const [now, setNow] = useState(() => Date.parse(feed.generatedAt))
    useEffect(() => {
        const tick = () => setNow(Date.now())
        const timer = window.setInterval(tick, 15_000)
        const first = window.setTimeout(tick, 0)
        return () => {
            window.clearInterval(timer)
            window.clearTimeout(first)
        }
    }, [])

    return (
        <div className='landing-surface-border overflow-hidden rounded-lg border border-ui-border bg-ui-panel px-3 sm:px-5'
            data-incident-feed-source='live-api' data-home-incident-panel='true'>
            <div className='flex items-center gap-2 pt-4 pb-2 sm:gap-3' data-home-incident-panel-header='true'>
                <span className='hidden size-8 place-items-center rounded-lg border border-ui-success/25 bg-ui-success/10 text-ui-success
                    min-[380px]:grid'>
                    <Radio className='size-4' aria-hidden />
                </span>
                <h2 id='latest-activity-title' className='mr-auto text-base font-semibold tracking-tight text-ui-text sm:text-lg'>
                    Latest victims
                </h2>
                <button type='button' onClick={onRefresh} disabled={refreshing} aria-label='Refresh victims' title='Refresh victims'
                    className='grid size-8 place-items-center rounded-full text-ui-muted hover:bg-ui-raised
                        hover:text-ui-text disabled:cursor-wait'>
                    <RefreshCw className={refreshing ? 'size-3.5 motion-safe:animate-spin' : 'size-3.5'} aria-hidden />
                </button>
                <Link href='/activity' className='inline-flex items-center gap-1 rounded-full border border-ui-border
                    px-2.5 py-1.5 text-xs text-ui-muted hover:text-ui-text'>
                    All victims <ArrowRight className='size-3.5' aria-hidden />
                </Link>
            </div>
            {items.length > 0 && feed.status !== 'live' && (
                <p role='status' className='text-xs text-ui-muted'>Feed is stale. Showing saved reports while reconnecting.</p>
            )}
            <div ref={viewportRef} className='h-[clamp(19rem,56svh,33rem)] min-w-0 overscroll-contain overflow-x-hidden overflow-y-auto
                [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'>
                {items.length ? (
                    <ul aria-labelledby='latest-activity-title' aria-busy={refreshing || loadingMore} className='divide-y divide-ui-border/50'>
                        {visibleItems.map(item => <VictimRow key={item.id} item={item} now={now} />)}
                    </ul>
                ) : <EmptyActivityState status={feed.status} refreshing={refreshing} />}
                <div ref={sentinelRef} className='px-4 py-4 text-center text-xs text-ui-muted'>
                    {loadingMore ? 'Loading...' : visibleCount < items.length || nextOffset !== null ? 'Scroll for more' : items.length ? 'End of list' : ''}
                </div>
            </div>
            {error ? <p className='border-t border-ui-danger/35 px-4 py-2 text-xs font-semibold text-ui-text'>{error}</p> : null}
        </div>
    )
}

const colors = [
    'bg-amber-500/10 text-[color-mix(in_srgb,var(--color-amber-500)_60%,var(--ui-text))]',
    'bg-violet-500/10 text-[color-mix(in_srgb,var(--color-violet-500)_60%,var(--ui-text))]',
    'bg-sky-500/10 text-[color-mix(in_srgb,var(--color-sky-500)_60%,var(--ui-text))]',
    'bg-rose-500/10 text-[color-mix(in_srgb,var(--color-rose-500)_60%,var(--ui-text))]',
    'bg-emerald-500/10 text-[color-mix(in_srgb,var(--color-emerald-500)_60%,var(--ui-text))]',
]

function disclosed(value?: string) {
    return value && !/^(not disclosed.*|unknown|n\/a|—)$/i.test(value.trim()) ? value.trim() : ''
}

function relativeAge(elapsed: number) {
    const minutes = Math.floor(elapsed / 60000)
    if (minutes < 1) return 'Just now'
    if (minutes < 60) return `${minutes} min ago`
    if (minutes < 1440) return `${Math.floor(minutes / 60)} hr ago`
    const days = Math.floor(minutes / 1440)
    return `${days} day${days === 1 ? '' : 's'} ago`
}

function victimDate(timestamp: number, now: number) {
    const [year, month, day] = new Date(timestamp).toISOString().slice(0, 10).split('-')
    return Number(year) === new Date(now).getUTCFullYear() ? `${day}.${month}` : `${day}.${month}.${year}`
}

function VictimRow({ item, now }: { item: IncidentFeedItem, now: number }) {
    const initial = Array.from(item.company.trim())[0]?.toUpperCase() || '?'
    const country = disclosed(item.country)
    const details = [disclosed(item.claimedData), disclosed(item.claimedDataSize)].filter(Boolean).join(' · ')
    const claimed = Date.parse(item.claimTime || '')
    const collected = Date.parse(item.collectedAt || '')
    const seen = Number.isFinite(collected) ? collected : claimed
    return (
        <li className='flex items-center gap-2.5 py-3 sm:gap-3.5'>
            <span aria-hidden className={`grid size-9 shrink-0 place-items-center rounded-xl border border-ui-border/60
                text-lg font-bold sm:size-11 ${colors[initial.charCodeAt(0) % colors.length]}`}>
                {initial}
            </span>
            <div className='min-w-0 flex-1'>
                <p className='wrap-anywhere text-sm font-semibold text-ui-text sm:text-base'>{item.company}</p>
                <div className='mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 wrap-anywhere text-xs text-ui-muted'>
                    <span className='rounded-full border border-ui-success/30 bg-ui-success/10 px-2 py-0.5 font-mono text-ui-success'>
                        {item.actor}
                    </span>
                    {country && (
                        <span className='inline-flex items-center gap-1'><MapPin className='size-3 shrink-0' aria-hidden />{country}</span>
                    )}
                    {details && <span>{details}</span>}
                    {Number.isFinite(claimed) && (
                        <span className='inline-flex items-center gap-1 tabular-nums'>
                            <CalendarDays className='size-3' aria-hidden />
                            <time dateTime={new Date(claimed).toISOString()}>{victimDate(claimed, now)}</time>
                        </span>
                    )}
                </div>
            </div>
            {Number.isFinite(seen) && Number.isFinite(now) && (
                <time className='shrink-0 rounded-full bg-ui-raised px-2 py-1 text-[11px] text-ui-muted tabular-nums sm:text-xs'
                    dateTime={new Date(seen).toISOString()} title={formatClaimTime(new Date(seen).toISOString())}>
                    {relativeAge(now - seen)}
                </time>
            )}
        </li>
    )
}

function latestActivityEmptyTitle(status: string) {
    if (status === 'unavailable') return 'Incident feed temporarily unavailable.'
    if (status === 'checking') return 'Monitoring incident sources.'
    return 'No recent activity yet.'
}

function EmptyActivityState({ status, refreshing }: { status: string, refreshing: boolean }) {
    return (
        <div className='grid h-full place-items-center px-4 py-8 text-center text-sm' role='status' aria-live='polite'>
            <div className='grid max-w-md justify-items-center gap-2 rounded-xl border border-ui-border bg-ui-raised/40 px-6 py-7'>
                <span className={`mb-1 h-2.5 w-2.5 rounded-full ${status === 'unavailable' ? 'bg-ui-warning' : 'animate-pulse bg-ui-primary'}`} aria-hidden='true' />
                <p className='font-semibold text-ui-text'>{latestActivityEmptyTitle(status)}</p>
                <p className='text-ui-muted'>{status === 'unavailable' ? 'The saved incident feed is empty. New mentions will appear when the service reconnects.' : 'New company mentions appear as they are found.'}</p>
                {refreshing ? <span className='mt-1 text-xs font-medium text-ui-muted'>Reconnecting to live activity…</span> : null}
            </div>
        </div>
    )
}
