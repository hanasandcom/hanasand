'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import ReviewSchedule from './ReviewSchedule'
import { reviewAdvice, summarize } from './summary'
import styles from './report.module.css'

type Report = ReturnType<typeof summarize>

function timestamp(time: number) {
    return new Date(time).toISOString().slice(0, 16).replace('T', ' ')
}

export default function ExposureReport({ organizationId, name }: { organizationId?: string, name: string }) {
    const [days, setDays] = useState(7)
    const [reports, setReports] = useState<Record<number, Report> | null>(null)
    const [failed, setFailed] = useState(false)
    useEffect(() => {
        const controller = new AbortController()
        async function load() {
            const query = new URLSearchParams()
            if (organizationId) query.set('organizationId', organizationId)
            const response = await fetch('/api/findings/alerts?' + query, { signal: controller.signal, cache: 'no-store' })
            if (!response.ok) throw new Error('Findings unavailable')
            const payload = await response.json()
            if (!Array.isArray(payload?.alerts)) throw new Error('Missing alerts')
            const end = Date.now()
            if (controller.signal.aborted) return
            if (new URLSearchParams(window.location.search).get('days') === '30') setDays(30)
            setReports({ 7: summarize(payload.alerts, end, 7), 30: summarize(payload.alerts, end, 30) })
        }
        void load().catch(() => { if (!controller.signal.aborted) setFailed(true) })
        return () => controller.abort()
    }, [organizationId])

    const report = reports?.[days]
    return (
        <main className={styles.sheet + ' mx-auto grid max-w-3xl gap-7 px-5 py-12 text-ui-text'}>
            <div>
                <p className='text-sm font-semibold'>Hanasand / {name}</p>
                <h1 className='mt-2 text-3xl font-bold tracking-tight'>Executive exposure report</h1>
            </div>
            {failed ? <p role='alert'>Unable to load this workspace’s findings. <button className='underline' onClick={() => window.location.reload()}>Try again</button></p>
                : !report ? <p role='status'>Loading findings…</p> : <>
                    <div className='flex flex-wrap items-center gap-4 text-sm print:hidden'>
                        {[7, 30].map(n => <button key={n} aria-pressed={days === n} onClick={() => setDays(n)} className='rounded-lg border border-ui-border px-3 py-2 aria-pressed:font-bold aria-pressed:underline'>{n} days</button>)}
                        <a href={'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify({ start: report.start, end: report.end, metrics: report.metrics }))} download='hanasand-metrics.json' className='underline'>Download metrics</a>
                        <button className='rounded-lg bg-ui-text px-4 py-2 text-ui-canvas' onClick={() => window.print()}>Print / Save PDF</button>
                    </div>
                    <ReviewSchedule key={days} days={days} end={report.end} />
                    <div aria-live='polite'>
                        <h2 className='text-lg font-semibold'>Last {days} days</h2>
                        <p className='text-sm text-ui-muted'>{timestamp(report.start)} to {timestamp(report.end)} UTC<br />Previous period began {timestamp(report.previous)} UTC.</p>
                        <p className='mt-4 wrap-anywhere'>{reviewAdvice(report)}</p>
                        <table className='mt-5 w-full text-right text-sm tabular-nums'>
                            <thead><tr><th className='text-left'>Measure</th><th>Current</th><th>Prior</th><th>Change</th></tr></thead>
                            <tbody>{report.metrics.map(({ label, now, before }) =>
                                <tr key={label} className='border-b border-ui-border'>
                                    <th scope='row' className='py-4 text-left font-normal'>{label}</th>
                                    <td className='font-bold'>{now}</td><td>{before}</td><td>{now > before ? '+' : ''}{now - before}</td>
                                </tr>)}</tbody>
                        </table>
                    </div>
                    <section>
                        <h2 className='text-lg font-semibold'>Supplier exposure</h2>
                        {report.suppliers.length ? <>
                            <p className='mt-1 text-sm text-ui-muted'>
                                Up to five vendor terms, ranked by high or critical matches awaiting review, then by total matches.
                            </p>
                            <table className='mt-3 w-full text-right text-sm tabular-nums'>
                                <thead><tr><th className='text-left'>Supplier</th><th>Current</th>
                                    <th>Prior</th><th>To review</th></tr></thead>
                                <tbody>{report.suppliers.slice(0, 5).map(({ term, now, before, openPriority }) => {
                                    const params = new URLSearchParams({ q: term })
                                    if (organizationId) params.set('org', organizationId)
                                    return <tr key={term} className='border-b border-ui-border'>
                                        <th scope='row' className='max-w-44 py-3 text-left font-medium wrap-anywhere'>
                                            <Link prefetch={false} className='underline' href={'/findings?' + params}>{term}</Link>
                                        </th>
                                        <td>{now}</td><td>{before}</td><td>{openPriority}</td>
                                    </tr>
                                })}</tbody>
                            </table>
                        </> : <p>No vendor terms matched in this period.</p>}
                        <nav className='mt-4 flex flex-wrap gap-4 text-sm font-semibold print:hidden' aria-label='Review exposure'>
                            <Link className='underline' href='/findings'>Open findings</Link>
                            <Link className='underline' href='/watchlists'>Review watchlists</Link>
                        </nav>
                    </section>
                    <p className='border-t border-ui-border pt-4 text-xs text-ui-muted'>Confidential · Based on the available findings snapshot, grouped by first observation. History may be incomplete. Duplicate IDs, false positives and undated matches ({report.undated}) are excluded. Matches indicate source claims, not confirmed breaches.</p>
                </>}
        </main>
    )
}
