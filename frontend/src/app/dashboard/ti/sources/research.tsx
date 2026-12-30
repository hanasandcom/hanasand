'use client'
import { getCookie } from 'hanasand/cookies'
import { createDeviceProof } from '@/utils/auth/deviceProof'
import { healthTarget } from '@/utils/tiAdmin/healthTarget'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { columns, labels, selectRows, studies, tabs, validReport, type Report, type Tab } from './researchModel'

const button = 'rounded-lg border border-ui-border px-3 py-2 text-sm hover:bg-ui-raised disabled:opacity-40'
const format = (n: number) => n.toLocaleString('en-US')

export default function Research() {
    const [report, setReport] = useState<Report>()
    const [status, setStatus] = useState('Loading research…')
    const [attempt, reload] = useState(0)
    useEffect(() => {
        const controller = new AbortController()
        const signal = controller.signal
        async function load() {
            setStatus('Loading research…')
            const { proof } = await createDeviceProof(getCookie('access_token') || '', 'GET', healthTarget)
            const res = await fetch('/api/ti/source-health?view=research', {
                signal, cache: 'no-store', headers: { 'x-ti-device-proof': proof },
            })
            if (signal.aborted) return
            if (res.status === 403 || res.status === 401) {
                setStatus('Sign in with a TI administrator account.')
                return
            }
            if (!res.ok) throw Error()
            const data = await res.json()
            if (!validReport(data)) throw Error()
            if (!signal.aborted) setReport(data)
        }
        load().catch(() => {
            if (!signal.aborted) setStatus('Could not load the research report.')
        })
        return () => controller.abort()
    }, [attempt])

    return <section className='grid min-w-0 gap-5 text-ui-text'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
            <div><Link className='text-sm text-ui-muted hover:underline' href='/ti/sources'>← Feeds</Link>
                <h1 className='mt-1 text-2xl font-semibold'>TI research</h1></div>
            {report && <span className='text-sm text-ui-muted'>{report.date} UTC · {report.version} · {report.hash}</span>}
        </div>
        {report ? <ResearchReport data={report} /> : <div role='status'>
            {status} <button className={button} onClick={() => reload(attempt + 1)}>Retry</button>
        </div>}
    </section>
}

export function ResearchReport({ data }: { data: Report }) {
    const [all, toggle] = useState(false)
    const [tab, change] = useState<Tab>('changes')
    return <>
        <label className='flex items-center gap-2 text-sm'>
            <input type='checkbox' checked={all} onChange={e => toggle(e.target.checked)} />
            Include older and undated publications in coverage
        </label>
        <div className='grid gap-3 lg:grid-cols-3'>
            {(Object.keys(studies) as (keyof typeof studies)[]).map(key => {
                const sample = data.studies[key]?.[all ? 0 : 1]
                if (!sample) return null
                return <article key={key} className='rounded-xl border border-ui-border bg-ui-panel p-4'>
                    <h2 className='font-semibold'>{studies[key][0]}</h2>
                    <p className='text-sm text-ui-muted'>{key === 'prospective' ? 'Since ' + data.fixed : 'Last 30 days'}</p>
                    <p className='my-2 text-3xl font-semibold tabular-nums text-ui-primary'>+{format(sample.added)}</p>
                    <p className='text-sm'>Incident IDs beyond {studies[key][1]}</p>
                    <p className='mt-2 text-xs text-ui-muted'>
                        {format(sample.baseline)} baseline · {format(sample.comparison)} compared · {format(sample.shared)} shared
                    </p>
                </article>
            })}
        </div>
        <nav className='flex flex-wrap gap-2' aria-label='Research tables'>
            {tabs.map(t => <button key={t} aria-pressed={t === tab} onClick={() => change(t)}
                className={button + ' aria-pressed:bg-ui-primary aria-pressed:text-ui-on-primary'}>{labels[t]}</button>)}
        </nav>
        <Results key={tab} data={data} tab={tab} />
    </>
}

function Results({ data, tab }: { data: Report, tab: Tab }) {
    const [query, filter] = useState('')
    const [page, move] = useState(0)
    const [sort, order] = useState({ col: -1, direction: 1 })
    const size = 30
    const list = useMemo(() => selectRows(data[tab], query, sort.col, sort.direction), [data, tab, query, sort])
    const notes = {
        changes: 'Persists means the weekly change holds after removing the largest source.',
        actors: 'Observations include mentions. Campaigns, techniques and software come from the catalog.',
        experiments: 'Collection windows include backfills. Earlier counts shared IDs observed first in the comparison group.',
        history: 'Catalog entries for actors observed in the last 30 days.',
        checks: 'Unmeasured fields lack reference labels.',
        scores: 'Benchmark from ' + (data.assessed || 'an undated run') + '. Sample sizes vary by task.',
        sources: 'Unique counts IDs seen here alone. First counts shared IDs reported here first.',
    }
    return <div className='min-w-0 rounded-xl border border-ui-border bg-ui-panel p-4'>
        <div className='flex flex-wrap items-center justify-between gap-3'>
            <h2 className='font-semibold'>{labels[tab]} · {format(list.length)}</h2>
            <input type='search' aria-label='Filter rows' placeholder='Filter rows' className={button + ' max-w-full bg-ui-canvas'}
                value={query} onChange={e => { filter(e.target.value); move(0) }} />
        </div>
        <p className='my-3 text-sm text-ui-muted'>{notes[tab]}</p>
        <div className='overflow-x-auto'>
            <table className='w-full text-left text-sm tabular-nums'>
                <thead><tr>{columns[tab].map((name, col) => <th key={name} className='whitespace-nowrap p-2'>
                    <button onClick={() => { order({ col, direction: sort.col === col ? -sort.direction : 1 }); move(0) }}>
                        {name}{sort.col === col && (sort.direction > 0 ? ' ↑' : ' ↓')}
                    </button>
                </th>)}</tr></thead>
                <tbody>{list.slice(page * size, (page + 1) * size).map((row, i) =>
                    <tr key={i} className='border-t border-ui-border hover:bg-ui-raised'>
                        {row.map((v, j) => <td key={j} className='max-w-80 min-w-20 wrap-break-word p-2'>
                            {typeof v === 'number' ? format(v) : v}
                        </td>)}
                    </tr>)}</tbody>
            </table>
        </div>
        {!list.length && <p role='status'>No matching rows</p>}
        {list.length > size && <div className='mt-4 flex items-center justify-end gap-2 text-sm'>
            <button className={button} disabled={!page} onClick={() => move(page - 1)}>Previous</button>
            {page + 1} / {Math.ceil(list.length / size)}
            <button className={button} disabled={(page + 1) * size >= list.length} onClick={() => move(page + 1)}>Next</button>
        </div>}
    </div>
}
