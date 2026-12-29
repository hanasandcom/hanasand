'use client'

import { getCookie } from 'hanasand/cookies'
import { createDeviceProof } from '@/utils/auth/deviceProof'
import { healthTarget } from '@/utils/tiAdmin/healthTarget'
import SourceTrace from './sourceTrace'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { DashboardPanel } from 'hanasand/dashboard'

type Day = { date: string, attempts: number, successes: number }
type Source = {
    id: string, name: string, status: string, lastAttemptAt: string | null,
    lastSuccessAt: string | null, nextAttemptAt: string | null,
    collectionExecutable?: boolean, paginationAudited?: boolean,
    parserAuditAt?: string | null, parserWarningCount?: number | null, parserDiagnostics?: string[],
    failureReason: string | null, paginationAuditAt: string | null, paginationIssueAt: string | null,
    paginationStopReason: string | null, paginationPagesFetched: number | null, history: Day[]
}
type Score = {
    metric: string, baseline: number | null, current: number | null,
    target: number, errors?: string[], examples?: string[], unit: '%' | 'count' | 'checks' | 'items' | 'sources' | 'cases', direction: 'min' | 'max', sampleSize: number | null
}
type Snapshot = { version: string, generatedAt: string, sources: Source[], scoreboard: Score[],
    releases?: { version: string, rows: Pick<Score, 'metric' | 'current' | 'sampleSize'>[] }[] }

const panel = 'overflow-hidden border-ui-border bg-ui-panel p-4 text-sm text-ui-text'
const input = 'rounded-md border border-ui-border bg-ui-panel px-3 py-2 text-ui-text'
const table = 'w-full text-left text-sm tabular-nums [&_th]:font-medium [&_th]:text-ui-muted [&_td]:py-3 [&_th]:py-2 [&_td]:pr-4 [&_th]:pr-4 [&_tr]:border-b [&_tr]:border-ui-border'
const size = 50

function date(value: string | null) {
    if (!value || !Number.isFinite(Date.parse(value))) return '—'
    return new Date(value).toISOString().slice(0, 16).replace('T', ' ')
}

function scoreExamples(row: Score, sources: Source[]) {
    switch (row.metric) {
        case 'Pagination audit coverage':
            return sources.filter(s => !s.paginationAudited).map(s => [s.name, s.failureReason].filter(Boolean).join(' · '))
        case 'Parser audit coverage':
            return sources.filter(s => !s.parserAuditAt).map(s => [s.name, s.failureReason].filter(Boolean).join(' · '))
        case 'Incomplete feed fetches':
            return sources.filter(s => s.paginationAudited && s.paginationIssueAt)
                .map(s => [s.name, s.paginationStopReason?.replaceAll('_', ' ')].filter(Boolean).join(' · '))
        case 'Sources with parser warnings':
            return sources.filter(s => s.parserAuditAt && s.parserWarningCount)
                .map(s => [s.name, ...s.parserDiagnostics ?? []].join(' · ').replaceAll('_', ' '))
        case 'Empty feed responses':
            return sources.filter(s => s.parserDiagnostics?.some(d => d === 'empty_response' || d === 'empty_feed')).map(s => s.name)
        default:
            return row.examples ?? []
    }
}

function Scoreboard({ data }: { data: Snapshot }) {
    const [selected, select] = useState(data.releases?.[0]?.version ?? '')
    const active = data.sources.filter(s => s.status === 'active' && s.collectionExecutable)
    const prior = data.releases?.find(r => r.version === selected)
    return <DashboardPanel className={panel}>
        <div className='flex flex-wrap items-center justify-between gap-3'>
            <h2 className='text-base font-semibold'>Quality · {data.version}</h2>
            <label>Compare with <select className='bg-transparent' value={selected} onChange={e => select(e.target.value)}>
                <option value=''>Baseline</option>
                {data.releases?.map(r => <option key={r.version}>{r.version}</option>)}
            </select></label>
            <span className='text-ui-muted'>Updated {date(data.generatedAt)} UTC</span>
        </div>
        <div className='overflow-x-auto'>
            <table className={table + ' min-w-[36rem]'}>
                <thead><tr>{['Metric', prior?.version ?? 'Baseline', 'Current', 'Target', 'Sample'].map(k => <th key={k}>{k}</th>)}</tr></thead>
                <tbody>{data.scoreboard.map(row => {
                    const examples = scoreExamples(row, active)
                    const old = prior?.rows.find(r => r.metric === row.metric)
                    const minimum = row.direction === 'min'
                    const previous = prior ? old?.current ?? null : row.baseline
                    const worse = previous !== null && row.current !== null &&
                        (minimum ? row.current < previous : row.current > previous)
                    const met = row.current !== null && (minimum ? row.current >= row.target : row.current <= row.target)
                    const format = (n: number | null) => n === null ? '—' : String(n) + (row.unit === '%' ? '%' : '')
                    return <tr key={row.metric}>
                        <td>{row.metric}{worse && <small className='ml-2 text-ui-warning'>Worse</small>}
                            {examples.length > 0 && <details className='max-w-md text-xs text-ui-muted'>
                                <summary className='cursor-pointer'>{row.unit === 'cases' ? 'Passed cases' :
                                    row.metric.endsWith('audit coverage') ? 'Unaudited feeds' : 'Affected feeds'} ({examples.length})</summary>
                                <ul className='max-h-56 overflow-y-auto'>{examples.map((example, i) =>
                                    <li key={i} className='py-1'>{example}</li>)}</ul>
                            </details>}
                            {row.errors?.map((error, i) => <div key={i} className='text-xs text-ui-warning'>{error}</div>)}
                        </td><td>{format(previous)}
                            {old?.sampleSize != null && <small className='text-ui-muted'> · n={old.sampleSize}</small>}</td>
                        <td className={met ? 'font-semibold' : row.current === null ? 'text-ui-muted' : 'text-ui-warning'}>{format(row.current)}</td>
                        <td>{minimum ? '≥' : '≤'} {format(row.target)}</td><td>{row.sampleSize ?? '—'}</td>
                    </tr>
                })}</tbody>
            </table>
        </div>
    </DashboardPanel>
}

function History({ days }: { days: Day[] }) {
    const attempts = days.reduce((sum, d) => sum + d.attempts, 0)
    const successes = days.reduce((sum, d) => sum + d.successes, 0)
    return <details>
        <summary className='cursor-pointer whitespace-nowrap'>{successes} / {attempts}</summary>
        {days.map(d => <div key={d.date} className='mt-1 whitespace-nowrap text-xs text-ui-muted'>{d.date} · {d.successes} / {d.attempts}</div>)}
    </details>
}

export function HealthReport({ data }: { data: Snapshot }) {
    const [selected, select] = useState<Pick<Source, 'id' | 'name'>>()
    const [query, search] = useState('')
    const [status, filter] = useState('')
    const [page, jump] = useState(0)
    const needle = query.toLowerCase().trim()
    const rows = data.sources.filter(s => (!status || (status === 'parser-warning' ? !!s.parserWarningCount : s.status === status))
        && [s.name, s.id, s.failureReason, s.paginationStopReason, ...s.parserDiagnostics ?? []].some(v => v?.toLowerCase().includes(needle)))
    const first = page * size
    return <>
        {selected && <SourceTrace source={selected} dismiss={() => select(undefined)} />}
        <DashboardPanel className={panel}>
            <div className='flex flex-wrap items-center gap-3'>
                <h2 className='mr-auto text-base font-semibold'>Source health · {data.sources.length}</h2>
                <button className={input} aria-haspopup='dialog' onClick={() => select({ id: '__all__', name: 'All runs' })}>All runs</button>
                <button className={input} aria-haspopup='dialog' onClick={() => select({ id: '__groups__', name: 'Related reports' })}>Related reports</button>
                <button className={input} aria-haspopup='dialog' onClick={() => select({ id: '__evidence__', name: 'Evidence' })}>Evidence</button>
                <input className={input} type='search' aria-label='Search sources' placeholder='Source, ID or failure' value={query}
                    onChange={e => { search(e.target.value); jump(0) }} />
                <select className={input} aria-label='Status' value={status} onChange={e => { filter(e.target.value); jump(0) }}>
                    <option value=''>All statuses</option>
                    <option value='parser-warning'>Parser warnings</option>
                    {[...new Set(data.sources.map(s => s.status))].sort().map(s => <option key={s}>{s}</option>)}
                </select>
            </div>
            <div className='mt-3 overflow-x-auto'>
                <table className={table + ' min-w-[68rem]'}>
                    <thead><tr>{['Source', 'Status', 'Last attempt', 'Last success', 'Next attempt', 'Last failure', 'Parser', 'Feed history', '7d OK / total'].map(k => <th key={k}>{k}</th>)}</tr></thead>
                    <tbody>{rows.slice(first, first + size).map((s, i) => <tr key={s.id + ':' + i}>
                        <td className='max-w-60 [overflow-wrap:anywhere]'>
                            <button className='text-left font-medium underline underline-offset-4' aria-haspopup='dialog'
                                onClick={() => select(s)}>{s.name}</button>
                            <div className='mt-1 text-xs text-ui-muted'>{s.id}</div>
                        </td>
                        <td>{s.status}</td>
                        {[s.lastAttemptAt, s.lastSuccessAt, s.nextAttemptAt].map((at, j) => <td key={j} className='whitespace-nowrap'>{date(at)}</td>)}
                        <td className='max-w-48 [overflow-wrap:anywhere]'>{s.failureReason || '—'}</td>
                        <td title={date(s.parserAuditAt ?? null)}>
                            {!s.parserAuditAt || s.parserWarningCount == null ? '—' : s.parserWarningCount
                                ? <span className='text-ui-warning'>{s.parserDiagnostics?.map(code =>
                                    code.replaceAll('_', ' ').replace(':', ' ×')).join(', ') || s.parserWarningCount + ' warnings'}</span>
                                : 'OK'}
                        </td>
                        <td className='max-w-48 [overflow-wrap:anywhere]' title={s.paginationIssueAt ? date(s.paginationIssueAt) : undefined}>
                            {s.paginationStopReason ? ({
                                response_byte_limit: 'Response too large', cross_origin_next: 'Next page on another host',
                                repeated_page: 'Pagination loop', page_limit: 'Page limit reached',
                            } as Record<string, string>)[s.paginationStopReason] ?? s.paginationStopReason : s.paginationAuditAt ? 'OK' : 'Not checked'}
                            {s.paginationStopReason && s.paginationPagesFetched != null ? ` · ${s.paginationPagesFetched} pages` : ''}
                        </td>
                        <td><History days={s.history} /></td>
                    </tr>)}</tbody>
                </table>
            </div>
            <div className='mt-3 flex flex-wrap items-center gap-3'>
                <span className='mr-auto text-ui-muted'>{rows.length ? (first + 1) + '–' + Math.min(first + size, rows.length) + ' of ' + rows.length : 'No matches'} · UTC</span>
                <button className={input + ' disabled:opacity-50'} disabled={!page} onClick={() => jump(page - 1)}>Previous</button>
                <button className={input + ' disabled:opacity-50'} disabled={first + size >= rows.length} onClick={() => jump(page + 1)}>Next</button>
            </div>
        </DashboardPanel>
    </>
}

export default function SourceHealth() {
    const [data, setData] = useState<Snapshot>()
    const [error, setError] = useState('')
    const [refresh, reload] = useState(0)
    useEffect(() => {
        const controller = new AbortController()
        const signal = controller.signal
        setError('')
        setData(undefined)
        createDeviceProof(getCookie('access_token') || '', 'GET', healthTarget).then(async ({ proof }) => {
            const res = await fetch('/api/ti/source-health', {
                signal, cache: 'no-store', headers: { 'x-ti-device-proof': proof },
            })
            if (res.status === 403 || res.status === 401) return setError('Access denied')
            if (!res.ok) throw Error()
            const json = await res.json()
            if (!Array.isArray(json.sources) || !Array.isArray(json.scoreboard)) throw Error()
            if (!signal.aborted) setData(json)
        }).catch(() => { if (!signal.aborted) setError('Source health unavailable') })
        return () => controller.abort()
    }, [refresh])
    return <>
        <div className='flex items-center justify-between text-sm text-ui-text'>
            <Link href='/ti/sources'>← Sources</Link>
            <button onClick={() => reload(refresh + 1)}>Refresh</button>
        </div>
        {data ? <><Scoreboard data={data} /><HealthReport data={data} /></> : <p role='status'>{error || 'Loading sources…'}</p>}
    </>
}
