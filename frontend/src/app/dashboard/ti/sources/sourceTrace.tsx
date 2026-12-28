'use client'

import { useEffect, useRef, useState } from 'react'
import { getCookie } from 'hanasand/cookies'
import { createDeviceProof } from '@/utils/auth/deviceProof'
import ClaimEvidence, { type EvidenceSnapshot } from './claimEvidence'
import RelatedReports, { type GroupSnapshot } from './relatedReports'
import { healthTarget } from '@/utils/tiAdmin/healthTarget'

type TraceRow = { id: string, at: string, outcome: string, reason: string | null, items?: number, runId?: string | null, uniqueContributions?: number, duplicates?: number, missedEntries?: number, untrackedEntries?: number, filteredEntries?: number }
type Trace = {
    sourceId: string, generatedAt: string,
    summary: { attempts: number, successfulAttempts: number, failedAttempts: number, observedItems: number, uniqueContributions: number, duplicates: number, missedEntries: number, untrackedEntries: number, filteredEntries: number },
    runs: (TraceRow & { items: number, runId: string | null, uniqueContributions: number, duplicates: number, missedEntries: number, untrackedEntries: number, filteredEntries: number })[],
    items: (TraceRow & { runId: string | null })[],
    runCounts: Record<string, number>, itemCounts: Record<string, number>
}

function time(value: string) {
    return new Date(value).toISOString().slice(0, 19).replace('T', ' ')
}

function TraceTable({ label, counts, rows }: {
    label: string, counts: Record<string, number>, rows: Trace['runs'] | Trace['items']
}) {
    const [outcome, filter] = useState('')
    const recent = rows.filter(r => !outcome || r.outcome === outcome)
    return <section className='mt-5'>
        <h3 className='font-semibold'>{label} · {Object.values(counts).reduce((sum, count) => sum + count, 0)}</h3>
        <p className='mt-1 text-ui-muted'>{Object.entries(counts).map(([name, count]) => name.replaceAll('_', ' ') + ' ' + count).join(' · ')}</p>
        {rows.length > 0 && <select className='mt-2 rounded-md border border-ui-border bg-ui-panel px-2 py-1'
            aria-label={label + ' outcome'} value={outcome} onChange={e => filter(e.target.value)}>
            <option value=''>Latest {rows.length}</option>
            {[...new Set(rows.map(r => r.outcome))].map(k => <option key={k} value={k}>{k.replaceAll('_', ' ')}</option>)}
        </select>}
        {rows.length > 0 && <div className='mt-2 max-h-64 overflow-auto'>
            <table className='w-full min-w-[40rem] text-left text-sm tabular-nums [&_td]:py-2 [&_td]:pr-3 [&_td]:align-top [&_tr]:border-b [&_tr]:border-ui-border'>
                <thead className='sticky top-0 bg-ui-panel text-ui-muted'>
                    <tr><th>Recent · UTC</th><th>ID</th><th>Outcome</th><th>{label === 'Runs' ? 'Seen' : 'Run ID'}</th>
                        {label === 'Runs' && <><th>Unique</th><th>Dupes</th><th>Missed</th><th>Untracked</th><th>Filtered</th></>}</tr>
                </thead>
                <tbody>{recent.map(r => <tr key={r.id}>
                    <td className='whitespace-nowrap'>{time(r.at)}</td>
                    <td className='max-w-56 break-all'>{r.id}</td>
                    <td>{r.outcome.replaceAll('_', ' ')}{r.reason && <p className='text-ui-muted'>{r.reason}</p>}</td>
                    <td className='max-w-56 break-all'>{label === 'Runs' ? r.items ?? '—' : r.runId ?? '—'}</td>
                    {label === 'Runs' && <><td>{r.uniqueContributions ?? '—'}</td><td>{r.duplicates ?? '—'}</td>
                        <td>{r.missedEntries ?? '—'}</td><td>{r.untrackedEntries ?? '—'}</td><td>{r.filteredEntries ?? '—'}</td></>}
                </tr>)}</tbody>
            </table>
        </div>}
    </section>
}

export function TraceReport({ trace }: { trace: Trace }) {
    return <>
        <p className='mt-3 text-ui-muted'>24h · {trace.summary.attempts} attempts · {trace.summary.uniqueContributions} unique · {trace.summary.duplicates} duplicates · {trace.summary.failedAttempts} failed · {trace.summary.missedEntries} missed · {trace.summary.untrackedEntries} untracked</p>
        <p className='mt-1 text-xs text-ui-muted'>Updated {time(trace.generatedAt)} UTC</p>
        <TraceTable label='Runs' counts={trace.runCounts} rows={trace.runs} />
        <TraceTable label='Captures' counts={trace.itemCounts} rows={trace.items} />
    </>
}

export default function SourceTrace({ source, dismiss }: { source: { id: string, name: string }, dismiss: () => void }) {
    const dialog = useRef<HTMLDialogElement>(null)
    const [trace, setTrace] = useState<Trace | GroupSnapshot | EvidenceSnapshot>()
    const [error, setError] = useState('')
    useEffect(() => {
        dialog.current?.showModal()
        const controller = new AbortController()
        const { signal } = controller
        createDeviceProof(getCookie('access_token') || '', 'GET', healthTarget).then(async ({ proof }) => {
            const response = await fetch('/api/ti/source-health?' + new URLSearchParams({ source: source.id }), {
                signal, cache: 'no-store', headers: { 'x-ti-device-proof': proof },
            })
            if (signal.aborted) return
            if ([401, 403].includes(response.status)) return setError('Access denied')
            if (!response.ok) throw Error()
            const result = await response.json()
            if (source.id === '__evidence__') {
                if (!Array.isArray(result.claims)) throw Error()
            } else if (source.id === '__groups__') {
                if (!Array.isArray(result.groups)) throw Error()
            } else if (result.sourceId !== source.id) throw Error()
            if (!signal.aborted) setTrace(result)
        }).catch(() => { if (!signal.aborted) setError('Data unavailable') })
        return () => controller.abort()
    }, [source.id])
    return <dialog ref={dialog} onClose={dismiss} aria-labelledby='trace-title'
        className='m-auto max-h-[90vh] w-[min(60rem,94vw)] rounded-xl border border-ui-border bg-ui-panel p-5 text-sm text-ui-text backdrop:bg-black/60'>
        <div className='flex items-center justify-between gap-3'>
            <h2 id='trace-title' className='break-all text-base font-semibold'>{source.name}</h2>
            <button onClick={() => dialog.current?.close()} className='rounded-md border border-ui-border px-3 py-1'>Close</button>
        </div>
        {!trace && <p role='status'>{error || 'Loading…'}</p>}
        {trace && 'claims' in trace && <ClaimEvidence snapshot={trace} />}
        {trace && 'groups' in trace && <RelatedReports snapshot={trace} />}
        {trace && 'runs' in trace && <TraceReport trace={trace} />}
    </dialog>
}
