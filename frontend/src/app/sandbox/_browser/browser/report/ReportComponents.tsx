'use client'

import { AskReport } from './ReportChat'
import { AlertTriangle } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { ChartNoAxesCombined, Route, ShieldCheck, Images, Network, Terminal, FileCode2, ListChecks, LockKeyhole, ChevronDown, Download, X } from 'lucide-react'
import BrowserRunMetrics, { type RunMetrics } from '../BrowserRunMetrics'

export type NetworkRequestRow = {
    url?: string
    method?: string
    status?: number
    failure?: string
    host?: string
    mimeType?: string
    durationMs?: number
    initiator?: string
    ip?: string
    asn?: string
    port?: number
    protocol?: string
    tlsSubject?: string
    tlsIssuer?: string
    tlsValidFrom?: number
    tlsValidTo?: number
    at?: string
}

const symbols: Record<string, typeof Route> = {
    Downloads: Download, 'Navigation': Route, 'Redirects': Route, Providers: ShieldCheck, Screenshots: Images, 'Network evidence': Network,
    Logs: Terminal, 'Load times': ChartNoAxesCombined, 'Source code': FileCode2, 'Script artifacts': FileCode2,
}

export function ReportPanel({ title, children, count, warning, manual=false, lazy=false }: { lazy?: boolean; manual?: boolean; warning?: string; title: string; children: ReactNode; count?: number }) {
    const [opened,setOpened]=useState(false)
    if (count === 0) return null
    const Icon = symbols[title] || ListChecks
    return (
        <details onToggle={e=>setOpened(e.currentTarget.open)} className='group/row min-w-0 border-t border-ui-border'>
            <summary className='flex cursor-pointer list-none items-center gap-3 py-3.5 text-sm text-ui-muted transition hover:text-ui-text group-open/row:text-ui-text [&::-webkit-details-marker]:hidden'>
                <Icon aria-hidden className='size-4'/><span className='mr-auto font-medium text-ui-text'>{title}</span>
                {warning && <span title={warning}><AlertTriangle aria-label={warning} className='size-4 text-ui-warning'/></span>}
                {count !== undefined && <span className='text-xs tabular-nums'>{count}</span>}
                <ChevronDown className='size-4 transition-transform group-open/row:rotate-180'/>
            </summary>
            <div className='min-w-0 pb-4 [overflow-wrap:anywhere]'>
                {warning && <p className='mb-2 text-xs text-ui-muted'>{warning}</p>}
                {opened && !manual && <AskReport section={title}/>}
                {(opened || (!manual && !lazy)) && children}</div>
        </details>
    )
}

export function ReportList({ items, empty }: { items: string[]; empty: string }) {
    const rows = items.map(item => item.trim()).filter(Boolean)
    if (!rows.length) return <p className='text-sm text-ui-muted'>{empty}</p>
    return <ul className='grid gap-2 text-sm text-ui-muted'>{rows.map(item => <li key={item} className='rounded-md border border-ui-border bg-ui-raised px-3 py-2'>{item}</li>)}</ul>
}

export function ReportStatistics({ metrics }: { metrics: RunMetrics }) {
    const dialog = useRef<HTMLDialogElement>(null)
    return <>
        <button type='button' aria-label='Statistics' title='Statistics' onClick={() => dialog.current?.showModal()} className='grid size-9 place-items-center rounded-full text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'><ChartNoAxesCombined className='h-5 w-5' /></button>
        <dialog ref={dialog} aria-labelledby='report-statistics-title' onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }} className='fixed inset-0 m-auto max-h-[80dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto rounded-lg border border-ui-border bg-ui-panel p-5 text-ui-text shadow-xl backdrop:bg-ui-backdrop'>
            <div className='mb-4 flex items-center justify-between gap-4'>
                <h2 id='report-statistics-title' className='text-lg font-semibold'>Statistics</h2>
                <button type='button' aria-label='Close statistics' onClick={() => dialog.current?.close()} className='rounded-md p-1 hover:bg-ui-raised'><X className='h-5 w-5' /></button>
            </div>
            <BrowserRunMetrics metrics={metrics} />
        </dialog>
    </>
}

export function ReportExport({ report, markdown }: { report: object; markdown: string }) {
    const [open, setOpen] = useState(false)
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')

    async function download(format: 'markdown' | 'json' | 'pdf') {
        setBusy(true)
        setError('')
        try {
            if (format === 'pdf') {
                const { exportReportPdf } = await import('./reportPdf')
                await exportReportPdf(markdown)
            } else {
                const content = format === 'json' ? JSON.stringify({ schemaVersion: 1, ...report }, null, 2) : markdown
                const url = URL.createObjectURL(new Blob([content], { type: format === 'json' ? 'application/json' : 'text/markdown;charset=utf-8' }))
                const link = document.createElement('a')
                link.href = url
                link.download = `browser-report.${format === 'json' ? 'json' : 'md'}`
                link.click()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
            }
            setOpen(false)
        } catch {
            setError('Could not export the report. Try again.')
        } finally {
            setBusy(false)
        }
    }

    return <div className='relative'>
        <button type='button' aria-label='Export' title='Export' aria-expanded={open} disabled={busy} onClick={() => setOpen(value => !value)} className='grid size-9 place-items-center rounded-full text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'><Download className='size-[18px]' /></button>
        {open ? <div aria-label='Export formats' className='absolute right-0 z-20 mt-1 grid min-w-36 rounded-md border border-ui-border bg-ui-panel p-1 shadow-lg' onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>{(['markdown', 'json', 'pdf'] as const).map(format => <button key={format} type='button' disabled={busy} onClick={() => void download(format)} className='rounded px-3 py-2 text-left text-sm hover:bg-ui-raised'>{format === 'markdown' ? 'Markdown' : format.toUpperCase()}</button>)}</div> : null}
        {error ? <p role='alert' className='mt-2 text-xs text-ui-text'>{error}</p> : null}
    </div>
}

export function networkRows(requests: NetworkRequestRow[], urls: string[]) {
    const rows = new Map<string, NetworkRequestRow & { observed: boolean }>()
    for (const request of requests) {
        if (!request.url) continue
        const key = `${request.method || 'GET'} ${request.url}`
        const previous = rows.get(key)
        rows.set(key, { ...previous, ...Object.fromEntries(Object.entries(request).filter(([, value]) => value !== undefined && value !== null)), observed: true, ...(request.status ? { failure: request.failure } : {}) })
    }
    const observed = new Set([...rows.values()].map(row => row.url))
    for (const url of new Set(urls)) if (url && !observed.has(url)) rows.set(`extracted ${url}`, { url, observed: false })
    return [...rows.values()]
}

export function NetworkCards({ requests, urls, complete }: { requests: NetworkRequestRow[]; urls: string[]; complete: boolean }) {
    const rows = networkRows(requests, urls)
    if (!rows.length) return <p className='text-sm text-ui-muted'>No network activity saved.</p>
    return <ul aria-label='Network requests and extracted URLs' className='grid max-h-[36rem] min-w-0 grid-cols-1 gap-2 overflow-y-auto overscroll-contain'>
        {rows.map(row=>{
            const url=row.url || ''
            let host=row.host, path=url
            try {
                const parsed=new URL(url)
                host=parsed.host
                path=parsed.pathname+parsed.search
            } catch { /* Preserve partial URLs from captures. */ }
            const certificate=row.tlsIssuer || row.tlsSubject
            const problem=row.failure || (row.status || 0)>=400
            const status=row.observed ? row.status || (row.failure?'Failed':'Requested') : complete?'Not contacted':'No captured request'
            return <li key={(row.method||'')+' '+url} className='min-w-0 rounded-xl border border-ui-border/60 bg-ui-panel text-xs'>
                <details className='group/request'>
                    <summary className='flex cursor-pointer list-none items-center gap-3 p-3 hover:bg-ui-raised [&::-webkit-details-marker]:hidden'>
                        <span className='grid min-w-0 flex-1 gap-1.5'>
                            <span className='flex flex-wrap items-center gap-2'>
                                {certificate && <LockKeyhole aria-label='Certificate captured' className='size-3.5 text-ui-muted'/>}
                                <strong className='min-w-0 truncate text-sm font-medium'>{host || 'Resource'}</strong>
                                {row.observed && <span className='font-mono text-ui-muted'>{row.method || 'GET'}</span>}
                                <span className={'ml-auto rounded-md bg-ui-raised px-2 py-0.5 font-medium tabular-nums '+(problem?'text-ui-warning':row.status && row.status<300?'text-ui-success':'text-ui-muted')}>{status}</span>
                            </span>
                            <span title={url} className='truncate font-mono text-ui-muted'>{path}</span>
                            <span className='flex flex-wrap gap-x-3 gap-y-1 text-ui-muted empty:hidden [overflow-wrap:anywhere]'>
                                {row.mimeType && <span>{row.mimeType}</span>}
                                {row.ip && <span>{row.ip}</span>}
                                {row.durationMs!==undefined && <span className='ml-auto tabular-nums'>{Math.round(row.durationMs)} ms</span>}
                            </span>
                        </span>
                        <ChevronDown className='size-4 shrink-0 text-ui-muted group-open/request:rotate-180'/>
                    </summary>
                    <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-2 border-t border-ui-border/60 p-3 [overflow-wrap:anywhere]'>
                        {Object.entries({URL:url,Failure:row.failure,Protocol:row.protocol,Port:row.port,ASN:row.asn,Initiator:row.initiator,Subject:row.tlsSubject,Issuer:row.tlsIssuer,Expires:row.tlsValidTo ? new Date(row.tlsValidTo*1000).toUTCString():undefined}).map(([key,value])=>value ? <div key={key} className='contents'><dt className='text-ui-muted'>{key}</dt><dd className='select-text'>{value}</dd></div>:null)}
                    </dl>
                </details>
            </li>
        })}
    </ul>
}
