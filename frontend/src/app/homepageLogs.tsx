'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { canViewHanasandInternalPages } from '@/utils/organizations/internalPageAccess'
import { logSearchParams, type LogEvent } from '@/utils/logs/search'
import { openHomeChat } from '@/components/header/homeChat'
import styles from './productDemo.module.css'

type Sample = { sampled_at: string, eps: number, pps: number }
type Metrics = { current: Sample, history: Sample[], generated_at: string }
const query = logSearchParams({ view: 'realtime', hours: '24', table: 'Logs', service: 'all', search: '', advanced: false, appliedHql: '', severity: 'all' })

function useStream<T>(path: string, visible: boolean) {
    const [value, setValue] = useState<T>()
    const [failed, fail] = useState(false)
    useEffect(() => {
        if (!visible) return
        const controller = new AbortController()
        let timer: number
        async function read() {
            try {
                const response = await fetch('/api/backend/logs/' + path, { signal: controller.signal, cache: 'no-store' })
                if (!response.ok) throw new Error()
                const data = await response.json()
                if (!controller.signal.aborted) {
                    setValue(data)
                    fail(false)
                }
            } catch {
                if (!controller.signal.aborted) { fail(true); setValue(undefined) }
            } finally {
                if (!controller.signal.aborted) timer = window.setTimeout(read, 5000)
            }
        }
        void read()
        return () => { controller.abort(); window.clearTimeout(timer) }
    }, [visible, path])
    return { value, failed }
}

function InternalFeed() {
    const { value, failed } = useStream<{ rows: LogEvent[] }>('search?' + query, true)
    if (!value?.rows) return <p>{failed ? 'Could not load internal events.' : 'Connecting to realtime logs…'}</p>
    const rows = value.rows.filter(row => ['high', 'critical'].includes(row.normalized.severity)).slice(0, 6)
    return rows.length ? <ul>{rows.map(({ id, normalized: event, event_timestamp: time }) => (
        <li key={id}>
            <Link prefetch={false} href={{ pathname: '/logs/realtime', query: { service: event.service } }}
                className='flex min-h-10 items-center gap-3 border-b border-ui-border/50 font-mono hover:underline'>
                <span className='text-ui-muted'>{new Date(time).toLocaleTimeString()}</span>
                <span className='min-w-0 flex-1 truncate'>{event.service}</span>
                <span className='text-ui-danger'>{event.severity}</span>
            </Link>
        </li>
    ))}</ul> : <p>No high or critical events in the last 24 hours.</p>
}

export default function HomepageLogs({ visible }: { visible: boolean }) {
    const { organizations, switching, loading, unavailable, organizationId } = useWorkspace()
    const allowed = !switching && !loading && !unavailable && canViewHanasandInternalPages(organizations)
    const [mode, select] = useState('Incoming')
    const internal = allowed && mode === 'Realtime'
    const { value, failed } = useStream<Metrics>('metrics/public', visible && !internal)
    const field = mode === 'Processed' ? 'pps' : 'eps'
    const points = value?.history?.slice(-60) || []
    const peak = Math.max(1, ...points.map(p => p[field]))
    const current = value?.current
    return (
        <>
            <div className={styles.body}>
                {internal ? visible && <InternalFeed key={organizationId} /> : current ? (
                    <div>
                        <div className='flex items-end justify-between gap-2'>
                            <span><strong className='text-3xl font-medium tabular-nums'>{current[field].toLocaleString()}</strong> / sec</span>
                            <span className='text-ui-muted'>{new Date(value.generated_at).toLocaleTimeString()}</span>
                        </div>
                        <div className='my-4 flex h-28 items-end gap-px' role='img' aria-label={mode + ' events per second, peak ' + peak}>
                            {points.map((point, i) => <span key={i} className='min-h-px flex-1 bg-ui-danger/70 hover:bg-ui-danger'
                                title={new Date(point.sampled_at).toLocaleTimeString() + ' · ' + point[field] + '/s'} style={{ height: point[field] / peak * 100 + '%' }} />)}
                        </div>
                        <button className='min-h-10 text-left font-medium hover:underline' onClick={() => openHomeChat(
                            'The public Logs dashboard sampled ' + current.eps + ' incoming and ' + current.pps + ' processed events per second at ' + value.generated_at + '. What else should I check to tell if a backlog is growing?'
                        )}>Ask Hanasand AI about these rates →</button>
                    </div>
                ) : <p>{failed ? 'Metrics unavailable. Retrying…' : 'Connecting to Logs…'}</p>}
            </div>
            <div className={styles.controls}>
                {(allowed ? ['Incoming', 'Processed', 'Realtime'] : ['Incoming', 'Processed']).map(label =>
                    <button key={label} aria-pressed={label === (mode === 'Realtime' && !allowed ? 'Incoming' : mode)} onClick={() => select(label)}>{label}</button>)}
            </div>
        </>
    )
}
