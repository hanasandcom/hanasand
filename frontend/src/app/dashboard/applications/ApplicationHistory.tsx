import { useCallback, useEffect, useState } from 'react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { series, summarizeTelemetry, type Reading } from './telemetrySeries'

type Policy = { revision: string, enabled: boolean, expires?: string, path?: string, rows: Reading[] }
const button = 'rounded-lg bg-ui-panel min-h-10 px-3 disabled:opacity-50 hover:underline'
const labels = {
    cpu: ['CPU', '%'], memory: ['Memory', ' MiB'], incoming: ['Network in', ' MB'], outgoing: ['Network out', ' MB'],
    latency: ['Health latency', ' ms'], uptime: ['Probe uptime', '%'], errors: ['Probe 5xx rate', '%'],
}
const display = (n: number | null, unit: string) => n === null ? '—' : Number(n.toFixed(3)) + unit
const time = (at: number | string) => new Date(at).toLocaleString()

function Timeline({ rows, hours, now }: { rows: Reading[], hours: number, now: number }) {
    const start = now - hours * 3600000
    const minutes = hours === 1 ? 5 : hours === 24 ? 15 : 120
    const points = series(rows, minutes)
    const totals = summarizeTelemetry(rows)
    if (!rows.length) return <p>No samples in this window. Active sampling may take several minutes to begin.</p>
    return <>
        <p>{time(start)} – {time(now)} · {totals.checks} probes · {totals.unavailable} unreadable samples</p>
        <div className='grid gap-2 sm:grid-cols-2'>
            {(Object.keys(labels) as (keyof typeof labels)[]).map(key => {
                const [name, unit] = labels[key]
                const peak = key === 'uptime' || key === 'errors' ? 100 : Math.max(.001, ...points.map(p => p[key] ?? 0))
                return <figure key={key} className='rounded-lg bg-ui-panel p-3'>
                    <figcaption className='flex justify-between gap-1'><strong>{name}</strong>{display(totals[key], unit)}</figcaption>
                    <svg viewBox='0 0 320 78' className='w-full text-ui-primary' role='img' aria-label={name + ' by time interval'}>
                        <path d='M4 6h312 M4 39h312 M4 72h312' stroke='currentColor' opacity='.2'/>
                        {points.map((point, i) => {
                            const value = point[key]
                            if (value === null) return null
                            const x = 4 + Math.max(0, point.at - start) / (now - start) * 312
                            const y = 72 - value / peak * 66
                            const prev = points[i-1]
                            return <g key={point.at}>
                                {prev && prev[key] !== null && point.at - prev.at === minutes * 60000 &&
                                    <line x1={4 + Math.max(0, prev.at - start) / (now - start) * 312}
                                        y1={72 - prev[key] / peak * 66} x2={x} y2={y} stroke='currentColor' strokeWidth='2'/>}
                                <circle cx={x} cy={y} r='2' fill='currentColor'>
                                    <title>{time(point.at)} · {display(value, unit)} · {point.checks} probes</title>
                                </circle>
                            </g>
                        })}
                    </svg>
                    <p className='text-xs text-ui-muted'>Scale 0 – {display(peak, unit)}</p>
                </figure>
            })}
        </div>
        <p className='text-ui-muted'>Each point covers {minutes} minutes. CPU, memory and latency show averages.
            Network totals are the latest Docker counters since container start and reset on replacement.
            Uptime counts HTTP 2xx and 3xx. Connection failures count as downtime. Missing checks are excluded. Stopped or busy servers can leave gaps.</p>
        <details><summary className='cursor-pointer'>Recent checks by deployment</summary>
            <ol className='max-h-52 overflow-auto'>{rows.slice(-100).reverse().map(row =>
                <li key={row.at}>{time(row.at)} · {row.deployment} · {row.status === null ? 'Unavailable' :
                    row.status ? 'HTTP ' + row.status + ' · ' + display(row.latency, ' ms') : 'Connection failed'}</li>)}</ol>
        </details>
    </>
}

export default function ApplicationHistory({ id }: { id: string }) {
    const [policy, setPolicy] = useState<Policy>()
    const [now, setNow] = useState(0)
    const [hours, setHours] = useState(24)
    const [release, setRelease] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const path = '/service-console/' + encodeURIComponent(id) + '/telemetry'
    const load = useCallback(async (action?: string, revision?: string) => {
        setBusy(true)
        setError('')
        try {
            if (action) await backendJsonRequest(path, {
                method: 'POST', body: JSON.stringify({ action, revision }), errorMessage: 'Could not change telemetry.',
            })
            const next = await backendJsonRequest<Policy>(path, { cache: 'no-store', errorMessage: 'History unavailable.' })
            setPolicy(next)
            setRelease(current => next.rows.some(r => r.deployment === current) ? current : '')
            setNow(Date.now())
        } catch (cause) {
            setPolicy(undefined)
            setError(cause instanceof Error ? cause.message : 'History unavailable.')
        } finally { setBusy(false) }
    }, [path])
    useEffect(() => { void load() }, [load])
    useEffect(() => {
        if (busy || !policy?.enabled) return
        const timer = window.setInterval(() => { if (!document.hidden) void load() }, 300000)
        return () => window.clearInterval(timer)
    }, [busy, policy?.enabled, load])
    const action = policy?.enabled ? 'disable' : 'enable'
    const rows = policy?.rows.filter(r => (!release || r.deployment === release) && Date.parse(r.at) >= now - hours * 3600000) ?? []
    return <section className='grid gap-3'>
        <div className='flex flex-wrap items-center gap-2'>
            <h3 className='mr-auto font-semibold'>Application history</h3>
            <button className={button} disabled={busy} onClick={() => load()}>{busy ? 'Loading…' : 'Refresh history'}</button>
        </div>
        {error && <p role='alert'>{error}</p>}
        {policy && <>
            <p>Opt in for 30 days. About every five minutes, sample Docker counters and check the local health endpoint
                {policy.path && <code> {policy.path}</code>}. Sampling follows eligible private releases of this service on this VM.
                History covers seven days. Up to five active applications.</p>
            {!policy.path && <p>Sampling requires a private running Compose deployment on your own server with a supported local health URL.</p>}
            <div className='flex flex-wrap items-center gap-2'>
                {policy.enabled && policy.expires && <span>Enabled until {time(policy.expires)}</span>}
                {(policy.enabled || policy.path) && <button disabled={busy} className={button}
                    onClick={() => load(action, policy.revision)}>{policy.enabled ? 'Stop sampling' : 'Enable sampling'}</button>}
                {policy.revision && <button disabled={busy} className={button} onClick={() => {
                    if (window.confirm('Stop sampling and permanently erase this application’s telemetry across all releases?')) {
                        void load('erase', policy.revision)
                    }
                }}>Erase history</button>}
            </div>
            <div className='flex flex-wrap gap-2'>
                <select className={button} aria-label='History window' value={hours} onChange={e => setHours(Number(e.target.value))}>
                    <option value='1'>Last hour</option><option value='24'>Last day</option><option value='168'>Last seven days</option>
                </select>
                <select className={button + ' max-w-full'} aria-label='Deployment filter' value={release} onChange={e => setRelease(e.target.value)}>
                    <option value=''>All deployments</option>
                    {[...new Set(policy.rows.map(row => row.deployment))].reverse().map(value =>
                        <option key={value} value={value}>{value === id ? 'Current · ' : ''}{value}</option>)}
                </select>
            </div>
            <Timeline rows={rows} hours={hours} now={now}/>
        </>}
    </section>
}
