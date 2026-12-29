'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { summarize } from './summary'
import styles from './report.module.css'

type Report = ReturnType<typeof summarize>

function timestamp(time: number) {
    return new Date(time).toISOString().slice(0, 16).replace('T', ' ')
}

function reminder(days: number, end: number) {
    const stamp = new Date(end).toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
    const data = [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Hanasand//Executive reports//EN',
        'BEGIN:VEVENT', 'UID:report-' + stamp + '@hanasand.com', 'DTSTAMP:' + stamp,
        'DTSTART:' + stamp, 'DURATION:PT15M', 'RRULE:FREQ=DAILY;INTERVAL=' + days,
        'SUMMARY:Review Hanasand exposure report', 'URL:https://hanasand.com/executive-reports?days=' + days,
        'END:VEVENT', 'END:VCALENDAR', '',
    ].join('\r\n')
    return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(data)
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
                        <a href={reminder(days, report.end)} download='hanasand-review.ics' className='underline'>Calendar reminder</a>
                        <button className='rounded-lg bg-ui-text px-4 py-2 text-ui-canvas' onClick={() => window.print()}>Print / Save PDF</button>
                    </div>
                    <div aria-live='polite'>
                        <h2 className='text-lg font-semibold'>Last {days} days</h2>
                        <p className='text-sm text-ui-muted'>{timestamp(report.start)} to {timestamp(report.end)} UTC<br />Previous period began {timestamp(report.previous)} UTC.</p>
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
                        <h2 className='text-lg font-semibold'>Vendor terms with the most matches</h2>
                        {report.vendors.length ? report.vendors.map(([term, count]) => <p key={term} className='flex justify-between gap-4 border-b border-ui-border py-2'><span className='break-all'>{term}</span><strong>{count}</strong></p>) : <p>No vendor terms matched in this period.</p>}
                    </section>
                    <p>{report.metrics[1].now ? 'Review high and critical matches first. Verify each claim against independent evidence before escalating.' : 'Check that the watchlist covers current vendors, brands and domains.'} <Link className='underline print:hidden' href='/findings'>Open findings</Link></p>
                    <p className='border-t border-ui-border pt-4 text-xs text-ui-muted'>Confidential · Based on the available findings snapshot, grouped by first observation. History may be incomplete. Duplicate IDs, false positives and undated matches ({report.undated}) are excluded. Matches indicate source claims, not confirmed breaches.</p>
                </>}
        </main>
    )
}
