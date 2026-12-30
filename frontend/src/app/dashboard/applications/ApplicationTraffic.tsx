'use client'

import { useEffect, useState } from 'react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import type { Operation } from '../activity/operations'

type Point = {
    requests: number, visitors: number, identified: number, bytes: number | null,
    client: number, server: number, p95: number | null, bucket: string,
}
type Data = { hosts: string[], host: string | null, since: string, truncated: boolean, total: Point, points: Point[] }
const labels = {
    requests: 'Requests', visitors: 'Visitor estimate', bytes: 'Data sent', p95: 'p95 latency', client: '4xx errors', server: '5xx errors',
}
type Metric = keyof typeof labels
const metrics = Object.keys(labels) as Metric[]
const control = 'min-h-10 max-w-full rounded-lg bg-ui-panel px-3'
const time = (at: string) => new Date(at).toLocaleString()

function label(row: Point, key: Metric) {
    const value = row[key]
    if (value === null || (key === 'visitors' && !row.identified)) return '—'
    if (key === 'bytes') {
        const i = Math.min(4, Math.max(0, Math.floor(Math.log10(value || 1) / 3)))
        return Number((value / 1000 ** i).toFixed(2)) + ' ' + ['B','kB','MB','GB','TB'][i]
    }
    return value.toLocaleString() + (key === 'p95' ? ' ms' : '')
}

function Graph({ data, hours }: { data: Data, hours: string }) {
    const [metric, select] = useState<Metric>('requests')
    const step = hours === '1' ? 300000 : 3600000
    const start = Math.floor(Date.parse(data.since) / step)
    const slots = Math.max(1, Math.floor(Date.now() / step) - start + 1)
    const max = Math.max(1, ...data.points.map(p => p[metric] ?? 0))
    return <>
        <div className='grid grid-cols-2 gap-2 sm:grid-cols-3'>
            {metrics.map(key => <button type='button' key={key} aria-pressed={metric === key} onClick={() => select(key)}
                disabled={key === 'visitors' && !data.total.identified}
                className='grid gap-1 rounded-lg border border-ui-border p-3 text-left aria-pressed:border-ui-primary disabled:opacity-60'>
                <span className='text-xs text-ui-muted'>{labels[key]}</span>
                <strong className='text-lg tabular-nums'>{label(data.total, key)}</strong>
            </button>)}
        </div>
        <figure>
            <figcaption>{labels[metric]} · {hours === '1' ? 'Five-minute intervals' : 'Hourly intervals'}</figcaption>
            <svg viewBox='0 0 600 100' role='img' aria-label={labels[metric] + ' over time'} className='w-full text-ui-primary'>
                <path d='M0 8h600 M0 52h600 M0 96h600' stroke='currentColor' opacity='.18'/>
                {data.points.map(point => {
                    const x = (Math.floor(Date.parse(point.bucket) / step) - start) * 600 / slots
                    const h = 88 * (point[metric] ?? 0) / max
                    return <rect key={point.bucket} x={x + 2} y={96 - h} width={Math.max(1, 600 / slots - 4)}
                        height={h} rx={2} fill='currentColor'>
                        <title>{time(point.bucket)} · {label(point, metric)}</title>
                    </rect>
                })}
            </svg>
            <div className='flex justify-between gap-2 text-xs text-ui-muted'><span>{time(data.since)}</span><span>Now</span></div>
        </figure>
        <details className='min-w-0'>
            <summary className='cursor-pointer'>View time intervals</summary>
            <div className='max-h-60 overflow-auto'><table className='w-full whitespace-nowrap text-left text-xs'>
                <thead><tr><th>Starting</th>{metrics.map(key => <th key={key} className='p-2'>{labels[key]}</th>)}</tr></thead>
                <tbody>{data.points.map(point => <tr key={point.bucket}>
                    <td>{time(point.bucket)}</td>{metrics.map(key => <td key={key} className='p-2'>{label(point, key)}</td>)}
                </tr>)}</tbody>
            </table></div>
        </details>
    </>
}

function Report({ app }: { app: Operation }) {
    const [host, choose] = useState('')
    const [hours, setHours] = useState('24')
    const [version, refresh] = useState(0)
    const [data, setData] = useState<Data>()
    const [failed, setFailed] = useState(false)
    useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        const params = new URLSearchParams({ hours, host })
        const path = '/service-console/' + encodeURIComponent(app.id) + '/traffic?' + params
        setData(undefined)
        setFailed(false)
        backendJsonRequest<Data>(path, { signal, cache: 'no-store', errorMessage: 'Traffic unavailable.' })
            .then(next => { if (!signal.aborted) setData(next) })
            .catch(() => { if (!signal.aborted) setFailed(true) })
        return () => controller.abort()
    }, [app.id, hours, host, version])
    return <div className='mt-4 grid min-w-0 gap-3'>
        <div className='flex flex-wrap gap-2'>
            {!!data?.hosts.length && <select className={control} aria-label='Public hostname' value={data.host || ''}
                onChange={e => choose(e.target.value)}>
                {!data.host && <option value=''>Choose an active hostname</option>}
                {data.hosts.map(name => <option key={name}>{name}</option>)}
            </select>}
            <select className={control} aria-label='Request window' value={hours} onChange={e => setHours(e.target.value)}>
                {['1','6','24'].map(value => <option key={value} value={value}>Last {value}h</option>)}
            </select>
            <button type='button' className={control} onClick={() => refresh(n => n+1)}>Refresh</button>
        </div>
        {failed ? <p role='alert'>Traffic unavailable. Refresh to try again.</p> : !data ? <p role='status'>Loading gateway data…</p>
            : !data.host ? <p>Choose an active website for this deployment.{' '}
                <a href='#domains' className='underline'>View domains</a></p>
                : !data.total.requests ? <p>No gateway records for {data.host} since {time(data.since)}.</p> : <>
                    {data.truncated && <p role='status'>Showing the latest 100,000 gateway records.</p>}
                    <Graph data={data} hours={hours}/>
                    <p className='text-ui-muted'>Counts include bots. Data sent covers response bodies.
                        95% of recorded requests finished within {label(data.total, 'p95')}. Buffers can drop records under load.</p>
                    <p className='text-ui-muted'>{data.total.identified
                        ? 'Visitors are distinct addresses per host and UTC day. Shared addresses and midnight resets affect counts.'
                        : 'Visitor estimates are unavailable because the gateway cannot verify client addresses for this hostname.'}</p>
                </>}
    </div>
}

export default function ApplicationTraffic({ app }: { app: Operation }) {
    const ws = useWorkspace()
    const [open, setOpen] = useState(false)
    if (ws.loading || ws.switching || ws.unavailable || ws.serviceAccount || ws.organizationId || ws.organizationName) return null
    return <details id='application-traffic' className='min-w-0 scroll-mt-24 rounded-xl border border-ui-border p-4'
        onToggle={e => setOpen(e.currentTarget.open)}>
        <summary className='cursor-pointer font-semibold'>Public website traffic</summary>
        {open && <Report key={app.id} app={app}/>}
    </details>
}
