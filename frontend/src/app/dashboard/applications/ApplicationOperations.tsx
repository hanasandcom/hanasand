'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { canCopyDisk } from '@/components/vms/vmHistory'
import VmSnapshots from '@/components/vms/vmSnapshots'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import type { Operation } from '../activity/operations'
import Recovery from '../activity/recovery'
import ServiceWatch from '../activity/serviceWatch'
import ApplicationHistory from './ApplicationHistory'
import ApplicationLogs from './ApplicationLogs'

export type Sample = {
    cpu: number, memory: number, at: number, restarts: number,
    events: { at: number, kind: string }[] | null,
}
const time = (at: number) => new Date(at).toLocaleTimeString()
const panel = 'min-w-0 grid gap-3 rounded-xl border border-ui-border p-4 scroll-mt-24'
const button = 'min-h-10 rounded-lg bg-ui-panel px-3 font-medium hover:underline disabled:opacity-50'

function Chart({ rows, metric }: { rows: Sample[], metric: 'cpu' | 'memory' }) {
    const label = metric === 'cpu' ? 'CPU' : 'Memory'
    const unit = metric === 'cpu' ? '%' : ' MiB'
    const peak = Math.max(...rows.map(row => row[metric]))
    const first = rows[0].at
    const last = rows[rows.length - 1]
    const points = rows.map(row => ({
        x: 5 + (row.at - first) / (last.at - first || 1) * 310,
        y: 88 - row[metric] / (peak || 1) * 80,
    }))
    return <figure className='min-w-0 rounded-lg bg-ui-panel p-3'>
        <figcaption className='flex justify-between gap-2'>
            <strong>{label} · {last[metric]}{unit}</strong><span className='text-ui-muted'>Peak {peak}{unit}</span>
        </figcaption>
        <svg viewBox='0 0 320 96' role='img' aria-label={label + ' across ' + rows.length + ' samples'} className='w-full text-ui-primary'>
            <path d='M5 8h310 M5 48h310 M5 88h310' stroke='currentColor' opacity='.15'/>
            {points.map(({ x, y }, i) => <g key={i}>
                {i > 0 && rows[i].at - rows[i-1].at < 45000 &&
                    <line x1={points[i-1].x} y1={points[i-1].y} x2={x} y2={y} stroke='currentColor' strokeWidth={2}/>}
                <circle cx={x} cy={y} r='3' fill='currentColor'><title>{time(rows[i].at)} · {rows[i][metric]}{unit}</title></circle>
            </g>)}
        </svg>
        <div className='flex justify-between text-xs text-ui-muted'><span>{time(first)}</span><span>{time(last.at)}</span></div>
    </figure>
}

function Telemetry({ app }: { app: Operation }) {
    const [rows, setRows] = useState<Sample[]>([])
    const [live, setLive] = useState(false)
    const [pending, setPending] = useState(false)
    const [request, setRequest] = useState(0)
    const [error, setError] = useState('')
    const eligible = app.status === 'running' && !!app.guestPort
    useEffect(() => {
        if (!eligible || !request) return
        const controller = new AbortController()
        const { signal } = controller
        const sample = async () => {
            setPending(true)
            try {
                const row = await backendJsonRequest<Sample>('/service-console/' + encodeURIComponent(app.id) + '/operations', {
                    method: 'POST', body: '{}', cache: 'no-store', signal, errorMessage: 'Sampling unavailable.',
                })
                if (signal.aborted) return
                setRows(prev => [...prev.slice(-59), row])
                setError('')
            } catch (e) {
                if (!signal.aborted) {
                    setLive(false)
                    setError(e instanceof Error ? e.message : 'Sampling unavailable.')
                }
            } finally {
                if (!signal.aborted) setPending(false)
            }
        }
        void sample()
        return () => controller.abort()
    }, [request, app.id, eligible])
    useEffect(() => {
        if (!live || pending) return
        const timer = window.setInterval(() => { if (!document.hidden) setRequest(n => n + 1) }, 15000)
        return () => window.clearInterval(timer)
    }, [live, pending])
    const last = rows.at(-1)
    return <>
        <section id='application-metrics' className={panel}>
            <ApplicationHistory id={app.id}/>
            <div className='flex flex-wrap items-center justify-between gap-2'>
                <h3 className='font-semibold'>Container metrics</h3>
                {eligible && <div className='flex gap-2'>
                    <button className={button} disabled={pending} onClick={() => setRequest(n => n + 1)}>
                        {pending ? 'Reading…' : 'Read metrics and logs'}
                    </button>
                    <button className={button} aria-pressed={live} onClick={() => {
                        if (!live && !pending && !last) setRequest(n => n + 1)
                        setLive(!live)
                    }}>{live ? 'Pause' : 'Auto-refresh every 15s'}</button>
                </div>}
            </div>
            <p className='text-ui-muted'>{eligible
                ? 'Private deployments only. Tracks the container publishing port ' + app.guestPort + '. One full CPU core is 100%.'
                : 'Container readings require a running private deployment with a local health port.'}</p>
            {error && <p role='alert'>{error} {last && 'Showing previous readings.'}</p>}
            {last && <>
                <div className='grid gap-3 sm:grid-cols-2'><Chart rows={rows} metric='cpu'/><Chart rows={rows} metric='memory'/></div>
                <details>
                    <summary className='cursor-pointer'>Session samples ({rows.length}/60) · Last read {time(last.at)} · Restarts {last.restarts}</summary>
                    <div className='max-h-52 overflow-auto'><table className='w-full text-left'>
                        <thead><tr><th>Time</th><th>CPU</th><th>Memory</th><th>Restarts</th></tr></thead>
                        <tbody>{rows.map(row => <tr key={row.at}>
                            <td>{time(row.at)}</td><td>{row.cpu}%</td><td>{row.memory} MiB</td><td>{row.restarts}</td>
                        </tr>)}</tbody>
                    </table></div>
                </details>
            </>}
            {app.endpoint && <ServiceWatch target={app}/>}
        </section>
        <ApplicationLogs app={app} sample={last}/>
    </>
}

function Backups({ app }: { app: Operation }) {
    const workspace = useWorkspace()
    const [vm, setVm] = useState<VM>()
    const [pending, setPending] = useState(false)
    const [failed, setFailed] = useState(false)
    const load = async () => {
        setPending(true)
        try {
            const list = await backendJsonRequest<VM[]>('/vm/' + encodeURIComponent(app.vmName), {
                cache: 'no-store', errorMessage: 'Server unavailable.',
            })
            const server = list.find(row => row.name === app.vmName && !row.organization_id && row.type === 'virtual-machine')
            if (!server || !canCopyDisk(server, workspace)) throw Error()
            setVm(server)
            setFailed(false)
        } catch { setFailed(true) } finally { setPending(false) }
    }
    return <section id='application-backups' className={panel}>
        <h3 className='font-semibold'>Backups and recovery</h3>
        <p>Restoring a disk replaces data for every application on <strong>{app.vmName}</strong>. Back up databases separately.
            {' '}<a className='underline' href='#release-controls'>Review an application rollback</a> to change only the release.</p>
        {vm ? <VmSnapshots vm={vm}/> : <button className={button} disabled={pending} onClick={load}>
            {pending ? 'Checking server…' : 'Check VM backup options'}
        </button>}
        {failed && <p role='status'>Cannot manage this disk here. <Link className='underline'
            href={'/vms/' + encodeURIComponent(app.vmName)}>Review server access and state</Link></p>}
        {app.status === 'running' && <Recovery deployment={app.id}/>}
    </section>
}

export default function ApplicationOperations({ app }: { app: Operation }) {
    const ws = useWorkspace()
    if (ws.loading || ws.switching || ws.unavailable || ws.serviceAccount || ws.organizationName || ws.organizationId) return null
    return <div className='grid gap-4' key={app.id}><Telemetry app={app}/><Backups app={app}/></div>
}
