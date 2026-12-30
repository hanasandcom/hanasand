import Link from 'next/link'
import { useState } from 'react'
import { serviceLogsLink } from '@/utils/toolHandoffs'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { redact } from '@/components/ai/assistant/pageContext'
import type { LogSearchResult } from '@/utils/logs/search'
import type { Operation } from '../activity/operations'
import type { Sample } from './ApplicationOperations'

type Entry = { at: string, level: string, text: string }
const input = 'min-h-10 rounded-lg bg-ui-panel px-3'

export default function ApplicationLogs({ app, sample }: { app: Operation, sample?: Sample }) {
    const [level, setLevel] = useState('')
    const [hours, setHours] = useState('1')
    const [search, setSearch] = useState('')
    const [entries, setEntries] = useState<Entry[]>()
    const [message, setMessage] = useState('')
    const [pending, setPending] = useState(false)
    const load = async () => {
        setPending(true)
        setMessage('')
        setEntries(undefined)
        try {
            const params = new URLSearchParams({ hours, service: app.serviceName, hql: 'Logs | take 100' })
            const data = await backendJsonRequest<LogSearchResult>('/logs/search?' + params, {
                cache: 'no-store', errorMessage: 'Logs unavailable.',
            })
            setEntries(data.rows.filter(({ normalized: n }) => n.service === app.serviceName && n.host === app.vmName)
                .slice(0, 100).map(({ event_timestamp, normalized: n }) => ({
                    at: new Date(event_timestamp).toLocaleString(), level: n.severity || n.level, text: redact(n.message.slice(0, 4000)),
                })))
        } catch { setMessage('Indexed logs unavailable. Check your log access or try again.') }
        finally { setPending(false) }
    }
    const rows = entries?.filter(row => (row.level + ' ' + row.text).toLowerCase().includes(search.toLowerCase()))
    const events = sample?.events?.filter(row => !level || level === row.kind).reverse()
    return <section id='application-logs' className='grid min-w-0 scroll-mt-24 gap-3 rounded-xl border border-ui-border p-4'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
            <h3 className='font-semibold'>Application logs</h3>
            <Link className='underline' href={serviceLogsLink(app.serviceName)}>Search service across hosts ↗</Link>
        </div>
        {sample && <div>
            <p className='text-ui-muted'>Container log categories at {new Date(sample.at).toLocaleTimeString()}.
                Keyword matches in up to 100 lines from the last 15 minutes. Raw text stays on the VM.</p>
            {events ? <>
                <select aria-label='Filter container events' className={input + ' my-2'} value={level} onChange={e => setLevel(e.target.value)}>
                    <option value=''>All categories ({sample.events?.length})</option>
                    {['error', 'warning', 'other'].map(kind => <option key={kind} value={kind}>
                        {kind} ({sample.events?.filter(row => row.kind === kind).length})
                    </option>)}
                </select>
                <ol className='max-h-40 overflow-auto font-mono text-xs'>{events.map((row, i) =>
                    <li key={i}>{new Date(row.at).toLocaleTimeString()} · {row.kind}</li>)}</ol>
                {!events.length && <p>No matching events.</p>}
            </> : <p>Container logs unavailable or too large to summarize.</p>}
        </div>}
        <p>Indexed logs for {app.serviceName} on {app.vmName}. Requires log access.</p>
        <div className='flex flex-wrap gap-2'>
            <select className={input} aria-label='Indexed log window' disabled={pending} value={hours}
                onChange={e => { setHours(e.target.value); setEntries(undefined) }}>
                {['1', '6', '24'].map(value => <option key={value} value={value}>Last {value}h</option>)}
            </select>
            <button disabled={pending} className={input + ' hover:underline'} onClick={load}>
                {pending ? 'Loading…' : 'Load indexed logs'}
            </button>
        </div>
        {message && <p role='status'>{message}</p>}
        {rows && <>
            <input type='search' aria-label='Filter loaded logs' className={input + ' min-w-0'} placeholder='Filter by level or message'
                value={search} onChange={e => setSearch(e.target.value)}/>
            <p role='status'>{rows.length} matches in up to 100 service results.</p>
            <ol className='max-h-72 overflow-auto font-mono text-xs'>{rows.map((row, i) =>
                <li key={i} className='border-b border-ui-border py-2 whitespace-pre-wrap wrap-anywhere'>
                    <strong>{row.at} · {row.level}</strong> {row.text}
                </li>)}</ol>
        </>}
    </section>
}
