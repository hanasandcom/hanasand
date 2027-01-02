import { PublicationNote, usePublicationNotes } from './publication-note'
import { Newspaper } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { formatDate } from '../pageClientShared'
import { displayRequirementText, type AnalystWorkItem } from '../pageModel'
import { safePublicTiUrl } from '../publicResultUrls'
import ReportRow from './report-row'

function usePreviousVisit(actor: string, groups: AnalystWorkItem[][]) {
    const [visit, setVisit] = useState<{ previous: number; now: number }>()
    const initialized = useRef(false)
    useEffect(() => {
        if (initialized.current || !groups.length) return
        initialized.current = true
        try {
            const key = 'ti:visit:' + actor.trim().toLowerCase()
            const time = Number(localStorage.getItem(key))
            const now = Date.now()
            if (time > 0 && time < now) setVisit({ previous: time, now })
            localStorage.setItem(key, String(now))
        } catch { /* Browsing without storage still shows the full list. */ }
    }, [actor, groups])
    return visit
}

export default function ActorPublications({ actor, groups }: { actor: string; groups: AnalystWorkItem[][] }) {
    const notes = usePublicationNotes(groups.flatMap(group => group.map(item => safePublicTiUrl(item.href))))
    const visit = usePreviousVisit(actor, groups)
    const rows = groups.map(group => {
        const item = group[0]
        const links = new Map<string, string>()
        for (const report of group) {
            const url = safePublicTiUrl(report.href)
            if (url) links.set(url, report.source || new URL(url).hostname)
        }
        const [url] = links.keys()
        const title = displayRequirementText(item.title)
        return <li key={item.id} className='grid gap-1 py-3 text-sm sm:grid-cols-[6rem_1fr]'>
            <time className='pt-0.5 text-xs tabular-nums text-ui-muted'>{formatDate(item.timestamp)}</time>
            <div className='min-w-0 [overflow-wrap:anywhere]'>
                {url ? <a className='hover:underline' href={url}>{title} ↗</a> : title}
                {url && <PublicationNote url={url} note={notes[url]} />}
                <div className='mt-1 flex flex-wrap gap-2 text-xs text-ui-muted'>
                    {links.size ? [...links].map(([href, label]) =>
                        <a key={href} className='hover:underline' href={href}>{label}</a>) : item.source}
                </div>
                {item.detail && item.detail !== item.title && !item.detail.startsWith('Captured source record') &&
                    <details className='mt-1 text-xs text-ui-muted'>
                        <summary className='cursor-pointer'>Summary</summary>
                        <p className='mt-1 leading-5'>{displayRequirementText(item.detail)}</p>
                    </details>}
            </div>
        </li>
    })
    const fresh = visit ? rows.filter((_, index) => {
        const date = Date.parse(groups[index][0].timestamp)
        return date > visit.previous && date <= visit.now
    }) : []
    if (!groups.length) return null
    return <section id='ti-activity'>
        {fresh.length > 0 && <div className='mb-3 text-sm font-medium'>
            {fresh.length} {fresh.length === 1 ? 'report' : 'reports'} since your last visit
            <ul className='divide-y divide-ui-border'>{fresh}</ul>
        </div>}
        <ReportRow icon={Newspaper} title='Recent activity' count={rows.length}>
            <ul className='divide-y divide-ui-border'>{rows}</ul>
        </ReportRow>
    </section>
}
