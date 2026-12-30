import Briefing from './Briefing'
import { publicBrief } from './brief'
import Link from 'next/link'
import { fetchSharedIncidentFeed } from '@/utils/dwm/sharedIncidentFeed'
import { normalizeIncidentFeed, incidentFeedFallback } from '../incidentFeed'
import { buildRouteMetadata } from '../seo'
import { summarize } from './summary'
import styles from './report.module.css'

export const dynamic = 'force-dynamic'
export const metadata = buildRouteMetadata({
    title: 'Recent ransomware claims by actor and country',
    description: 'Explore recent public claims, reporting dates and the countries identified in source reports.',
    path: '/intelligence',
})

async function readFeed() {
    try {
        const response = await fetchSharedIncidentFeed(new URLSearchParams({ limit: '100' }), { timeoutMs: 5000 })
        if (response.ok) return normalizeIncidentFeed(await response.json())
    } catch {
        // Preserve the rest of the page during a feed outage.
    }
    return incidentFeedFallback('unavailable', 100)
}

function Ranking({ title, rows }: { title: string, rows: [string, number][] }) {
    return <section><h2>{title}</h2>
        {rows.length === 0 && <p>No recognized entries in this sample.</p>}
        {rows.slice(0, 8).map(([name, count]) => <Link className={styles.row} key={name} href={'/ti?q=' + encodeURIComponent(name)}>
            <span>{name}</span><strong>{count}</strong>
        </Link>)}
    </section>
}

export default async function Intelligence() {
    const feed = await readFeed()
    const now = new Date()
    const sample = summarize(feed.items, now.getTime())
    const { actors, countries, coverage, days } = sample
    const max = Math.max(1, ...days.map(day => day.count))
    return <main className={styles.report}>
        <Link href='/'>Hanasand</Link> / Threat intelligence
        <h1>Recent exposure claims</h1>
        <p>These are claims from public sources. A mention alone does not confirm a breach.</p>
        <Briefing text={feed.items.length ? publicBrief(sample, feed.items.length, now.toISOString(), feed.status) : ''} />
        {feed.items.length ? <>
            <p>{feed.items.length} recent records · {coverage} with a recognized country · Feed {feed.status}</p>
            <section><h2>Claim dates in this sample</h2>
                <div className={styles.plot}>{days.map(({ date, count }) =>
                    <div key={date}><strong>{count}</strong><div style={{ height: 105 * count / max }} />
                        <time dateTime={date}>{date.slice(5)}</time></div>)}</div>
                <p>Last seven UTC dates, including today.
                    Older records can fall outside this sample. A zero means no matching records here.</p>
            </section>
            <div className={styles.grid}>
                <Ranking title='Most cited actors' rows={actors} />
                <Ranking title='Reported countries' rows={countries} />
            </div>
        </> : <p role='status'>{feed.status === 'unavailable' ? 'The feed is temporarily unavailable.' : 'No claims to show.'}
            <Link href='/intelligence'>Try again</Link></p>}
        <nav><Link href='/ti'>Search intelligence →</Link><Link href='/demo'>Investigate a sample alert →</Link>
            <Link href='/executive-reports'>Workspace reports →</Link></nav>
    </main>
}
