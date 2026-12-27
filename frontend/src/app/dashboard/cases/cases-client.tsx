'use client'

import Link from '@/components/organizations/workspaceLink'
import { CreateCase } from './create-case'
import { CalendarClock, CloudOff, Filter, Loader2, RefreshCw } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { caseDetailHref } from './caseRoutes'
import { fetchCaseSource } from './caseData'
import { CaseMergeDialog } from './case-merge-dialog'
import { date } from './caseDate'
import { humanReviewLabel, requiresHumanReview } from './caseResolution'
import type { CaseRow } from './caseTypes'

export default function CasesClient({ organizationId }: { organizationId?: string }) {
    const [collections, setCollections] = useState<{ intelligence: CaseRow[], monitoring: CaseRow[] }>({ intelligence: [], monitoring: [] })
    const rows = useMemo(() => [...collections.intelligence, ...collections.monitoring].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')), [collections])
    const [warnings, setWarnings] = useState<Partial<Record<'intelligence' | 'monitoring', string>>>({})
    const [pending, setPending] = useState(2)
    const loading = pending > 0
    const hasWarnings = Object.values(warnings).some(Boolean)
    const unavailable = !loading && rows.length === 0 && hasWarnings
    const [revision, setRevision] = useState(0)
    const [nextCursor, setNextCursor] = useState<string | null>(null)
    const [query, setQuery] = useState('')
    const [status, setStatus] = useState('active')
    const [severity, setSeverity] = useState('all')
    const [source, setSource] = useState('all')
    const [owner, setOwner] = useState('all')
    const [resolutionType, setResolutionType] = useState('all')
    const [review, setReview] = useState('all')
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [selectedIds, setSelectedIds] = useState<string[]>([])
    const [mergeTarget, setMergeTarget] = useState('')
    const [mergeOpen, setMergeOpen] = useState(false)
    const [mergeBusy, setMergeBusy] = useState(false)
    const [mergeError, setMergeError] = useState('')
    const [cursor, setCursor] = useState<string | null>(null)
    const scrollContainer = useRef<HTMLDivElement>(null)
    const loadMoreSentinel = useRef<HTMLDivElement>(null)
    const loadingMore = useRef(false)
    useEffect(() => {
        const controller = new AbortController()
        const sources = cursor ? ['intelligence'] as const : ['intelligence', 'monitoring'] as const
        setPending(sources.length)
        for (const collection of sources) {
            const params = new URLSearchParams(organizationId ? { organizationId } : {})
            params.set('collection', collection)
            if (collection === 'monitoring') params.set('view', 'summary')
            if (cursor) params.set('cursor', cursor)
            void fetchCaseSource(`/api/cases?${params}`, controller.signal).then(async response => {
                if (controller.signal.aborted) return
                if ([401, 403].includes(response.status)) {
                    setCollections({ intelligence: [], monitoring: [] })
                    setWarnings({ [collection]: 'Case access could not be verified. Sign in again or check your organization access.' })
                    setNextCursor(null)
                    setPending(0)
                    controller.abort()
                    return
                }
                const payload = await response.json().catch(() => null)
                if (controller.signal.aborted) return
                const incoming: CaseRow[] = payload?.items || payload?.cases
                if (!response.ok || !Array.isArray(incoming)) throw new Error(safeCaseLoadError(response.status))
                setCollections(current => ({ ...current, [collection]: cursor ? Array.from(new Map([...current[collection], ...incoming].map(row => [row.caseId || row.id, row])).values()) : incoming }))
                if (collection === 'intelligence') setNextCursor(payload.nextCursor && payload.nextCursor !== cursor ? payload.nextCursor : null)
                setWarnings(current => ({ ...current, [collection]: payload.warnings?.join(' ') || undefined }))
            }).catch(error => {
                if (controller.signal.aborted) return
                if (collection === 'intelligence') setNextCursor(null)
                setWarnings(current => ({ ...current, [collection]: error instanceof Error ? error.message : safeCaseLoadError(503) }))
            }).finally(() => { if (!controller.signal.aborted) setPending(current => current - 1) })
        }
        return () => controller.abort()
    }, [organizationId, revision, cursor])
    useEffect(() => { if (!loading) loadingMore.current = false }, [loading])
    useEffect(() => {
        if (loading || !hasWarnings) return
        const retry = window.setTimeout(() => setRevision(value => value + 1), 5_000)
        return () => window.clearTimeout(retry)
    }, [hasWarnings, loading])
    useEffect(() => {
        const sentinel = loadMoreSentinel.current
        const root = scrollContainer.current
        if (!sentinel || !root || !nextCursor || loading) return
        const observer = new IntersectionObserver(entries => {
            if (entries.some(entry => entry.isIntersecting) && !loadingMore.current) {
                loadingMore.current = true
                setCursor(nextCursor)
            }
        }, { root, rootMargin: '160px 0px' })
        observer.observe(sentinel)
        return () => observer.disconnect()
    }, [nextCursor, loading])
    const visible = rows.filter(row => {
        const active = !['resolved', 'closed', 'suppressed', 'false_positive'].includes(row.status)
        if (status !== 'all' && (status === 'active' ? !active : row.status !== status)) return false
        if (severity !== 'all' && (row.severity || row.priority) !== severity) return false
        if (source !== 'all' && (row.source || 'intelligence') !== source) return false
        if (owner !== 'all' && (row.assignedOwner || 'unassigned') !== owner) return false
        if (resolutionType !== 'all' && row.resolution?.type !== resolutionType) return false
        if (review === 'confirmed' && !row.resolution?.confirmedAt) return false
        if (review === 'pending' && !requiresHumanReview(row.resolution)) return false
        return [row.id, row.title, row.summary, row.actor, row.victimName, row.company, row.source, row.assignedOwner].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase())
    })
    const selectedRows = selectedIds.map(id => rows.find(row => (row.caseId || row.id) === id)).filter((row): row is CaseRow => Boolean(row))
    const mergeAnchor = selectedRows[0]
    const canSelectForMerge = (row: CaseRow) => row.source === 'monitoring' && row.canManage === true && Boolean(row.automationId)
        && (!mergeAnchor || (row.automationId === mergeAnchor.automationId && row.organizationId === mergeAnchor.organizationId))
    const submitMerge = async () => {
        const sourceIds = selectedIds.filter(id => id !== mergeTarget)
        if (!mergeTarget || !sourceIds.length || mergeBusy) return
        setMergeBusy(true)
        setMergeError('')
        try {
            const params = new URLSearchParams(organizationId ? { organizationId } : {})
            const response = await fetch(`/api/cases/monitoring/merge?${params}`, {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ targetId: mergeTarget, sourceIds }),
            })
            const payload = await response.json().catch(() => null)
            if (!response.ok) throw new Error(payload?.error || 'The cases could not be merged.')
            setMergeOpen(false)
            setSelectedIds([])
            setCursor(null)
            setNextCursor(null)
            loadingMore.current = false
            setRevision(value => value + 1)
        } catch (error) {
            setMergeError(error instanceof Error ? error.message : 'The cases could not be merged.')
        } finally {
            setMergeBusy(false)
        }
    }
    return <section className='flex h-full min-h-0 min-w-0 flex-col rounded-lg border border-ui-border bg-ui-panel'>
        <div className='flex flex-wrap items-center justify-between gap-3 border-b border-ui-border p-4'>
            <div>
                <h1 className='text-lg font-semibold text-ui-text'>Cases</h1>
                {(!loading || rows.length > 0) && !unavailable && <p className='mt-1 text-xs text-ui-muted'>{visible.length} {visible.length === 1 ? 'case' : 'cases'}</p>}
            </div>
            <div className='flex items-center gap-2'>{selectedIds.length >= 2 && <button type='button' className='rounded border border-ui-border px-3 py-2 text-sm text-ui-text' onClick={() => { setMergeTarget(selectedIds[0]!); setMergeError(''); setMergeOpen(true) }}>Merge {selectedIds.length} cases</button>}<CreateCase organizationId={organizationId} />
                <button type='button' aria-label={filtersOpen ? 'Hide filters' : 'Show filters'} aria-expanded={filtersOpen} title={filtersOpen ? 'Hide filters' : 'Show filters'} className='inline-flex h-8 w-8 items-center justify-center rounded text-ui-text transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary' onClick={() => setFiltersOpen(value => !value)}>
                    <Filter className='h-4 w-4' aria-hidden='true' />
                </button>
                <button type='button' aria-label='Refresh cases' title='Refresh cases' className='inline-flex h-8 w-8 items-center justify-center rounded text-ui-text transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-primary' onClick={() => { setNextCursor(null); loadingMore.current = false; setCursor(null); setRevision(value => value + 1) }}>
                    <RefreshCw className='h-4 w-4' aria-hidden='true' />
                </button></div>
        </div>
        {filtersOpen && <div className='flex flex-wrap items-end gap-3 p-4'>
            <CaseFilter label='Status' value={status} onChange={setStatus} options={['active', 'all', 'open', 'in_progress', 'escalated', 'resolved', 'closed', 'suppressed', 'false_positive']} />
            <CaseFilter label='Severity' value={severity} onChange={setSeverity} options={['all', 'critical', 'high', 'medium', 'low']} />
            <CaseFilter label='Source' value={source} onChange={setSource} options={['all', 'monitoring', 'security', 'intelligence', 'manual']} />
            <CaseFilter label='Owner' value={owner} onChange={setOwner} options={['all', 'unassigned', ...Array.from(new Set(rows.map(row => row.assignedOwner).filter((value): value is string => Boolean(value)))).sort()]} />
            <CaseFilter label='Resolved by' value={resolutionType} onChange={value => { setResolutionType(value); if (value !== 'all') setStatus('all') }} options={['all', 'human', 'ai', 'automation', 'unknown']} />
            <CaseFilter label='Human review' value={review} onChange={value => { setReview(value); if (value !== 'all') setStatus('all') }} options={['all', 'pending', 'confirmed']} />
            <button type='button' className='px-2 py-2 text-sm text-ui-primary' onClick={() => { setQuery(''); setStatus('active'); setSeverity('all'); setSource('all'); setOwner('all'); setResolutionType('all'); setReview('all') }}>Reset filters</button>
            <input aria-label='Search cases' placeholder='Search cases' value={query} onChange={event => setQuery(event.target.value)} className='w-44 min-w-0 max-w-full rounded border border-ui-border bg-ui-canvas p-2 text-sm text-ui-text' />
        </div>}
        {!unavailable && hasWarnings && <p role='status' className='px-4 pb-2 text-xs text-ui-muted'>Some cases couldn’t be loaded.</p>}
        {mergeError && !mergeOpen && <p role='alert' className='px-4 pb-3 text-sm text-ui-text'>{mergeError}</p>}
        {loading && rows.length > 0 && <p role='status' className='px-4 pb-3 text-sm text-ui-muted'>Updating cases…</p>}
        {loading && rows.length === 0 && <div role='status' aria-label='Loading cases' aria-busy='true' className='grid min-h-0 flex-1 place-items-center'><Loader2 className='site-loading-icon' aria-hidden='true' /></div>}
        {unavailable && <div role='status' className='grid min-h-0 flex-1 place-content-center justify-items-center gap-2 px-5 text-center text-ui-muted'>
            <CloudOff className='h-5 w-5' aria-hidden='true' />
            <p className='text-sm font-medium text-ui-text'>Server restarting…</p>
        </div>}
        {(!loading || rows.length > 0) && !unavailable && <div ref={scrollContainer} className='min-h-0 flex-1 overflow-auto overscroll-contain'>{!visible.length && !loading && !nextCursor && <p className='p-4 text-ui-muted'>{rows.length ? 'No cases match the current filters.' : 'No cases yet.'}</p>}
            {visible.length > 0 && <div className='grid gap-2.5 p-3'>
                {visible.map(row => {
                    const reviewLabel = humanReviewLabel(row.resolution)
                    const id = row.caseId || row.id
                    const selected = selectedIds.includes(id)
                    const mergeSelectable = canSelectForMerge(row)
                    const severityLabel = row.severity || row.priority
                    const statusLabel = row.status.replaceAll('_', ' ')
                    const sourceLabel = (row.source || 'intelligence').replaceAll('_', ' ')
                    return <article key={id} className='rounded-xl border border-ui-border bg-ui-raised/55 p-3 text-ui-text transition-colors hover:border-ui-primary/45'>
                        <div className='flex min-w-0 items-start gap-2.5'>
                            {(mergeSelectable || selected) && <input type='checkbox' aria-label={`Select ${row.title || row.id} for merge`} checked={selected} className='mt-1 h-4 w-4 shrink-0 accent-ui-primary' onChange={event => {
                                setMergeError('')
                                setSelectedIds(current => event.target.checked ? [...current, id].slice(-50) : current.filter(value => value !== id))
                            }} />}
                            <div className='min-w-0 flex-1'>
                                <div className='flex flex-wrap items-start justify-between gap-x-3 gap-y-1'>
                                    <Link className='min-w-0 flex-1 font-semibold leading-snug text-ui-text hover:text-ui-primary' href={caseDetailHref(id, undefined, row.organizationId || organizationId)}>{row.title || row.id}</Link>
                                    <span className='inline-flex shrink-0 items-center gap-1 text-[11px] text-ui-muted'><CalendarClock className='h-3 w-3' aria-hidden='true' />{date(row.updatedAt || row.createdAt)}</span>
                                </div>
                                {row.summary && <p className='mt-1.5 line-clamp-2 max-w-4xl wrap-break-word text-xs leading-relaxed text-ui-muted'>{row.summary}</p>}
                                <div className='mt-2 flex flex-wrap items-center gap-1.5'>
                                    {severityLabel && <CasePill>{severityLabel}</CasePill>}
                                    <CasePill>{statusLabel}</CasePill>
                                    <CasePill>{sourceLabel}</CasePill>
                                    <CasePill>{row.assignedOwner || 'Unassigned'}</CasePill>
                                    {row.resolution && <CasePill>{row.resolution.type === 'ai' ? 'AI resolved' : row.resolution.type === 'automation' ? 'Auto-resolved' : row.resolution.type === 'unknown' ? 'Resolver unknown' : `Resolved by ${row.resolution.actor || 'human'}`}{reviewLabel && ` · ${reviewLabel}`}</CasePill>}
                                </div>
                                {[row.actor, row.victimName || row.company].filter(Boolean).length > 0 && <p className='mt-1.5 truncate text-[11px] text-ui-muted'>{[row.actor, row.victimName || row.company].filter(Boolean).join(' · ')}</p>}
                            </div>
                        </div>
                    </article>
                })}
            </div>}
            <div ref={loadMoreSentinel} aria-hidden='true' className='h-px' />
            {!loading && !nextCursor && rows.length > 0 && <p className='px-4 py-2 text-xs text-ui-muted/70'>No more cases</p>}
        </div>}
        <CaseMergeDialog open={mergeOpen} targetId={mergeTarget} rows={selectedRows} selectedCount={selectedIds.length}
            busy={mergeBusy} error={mergeError} onTargetChange={setMergeTarget} onClose={() => setMergeOpen(false)} onSubmit={() => void submitMerge()} />
    </section>
}

function CasePill({ children }: { children: ReactNode }) {
    return <span className='inline-flex max-w-full items-center rounded-full border border-ui-border/80 bg-ui-panel px-2 py-0.5 text-[10px] font-medium capitalize leading-4 text-ui-muted'>{children}</span>
}

function safeCaseLoadError(status?: number) {
    return status && status >= 500
        ? 'Cases are temporarily unavailable.'
        : 'Cases could not be loaded.'
}

function CaseFilter({ label, value, onChange, options }: { label: string, value: string, onChange: (value: string) => void, options: string[] }) {
    const display = (option: string) => option === 'active' ? 'Active cases' : option === 'ai' ? 'AI' : option.replaceAll('_', ' ').replace(/^./, letter => letter.toUpperCase())
    return <label className='grid gap-1 text-xs text-ui-muted'>{label}<select aria-label={label} className='rounded border border-ui-border bg-ui-canvas p-2 text-sm text-ui-text' value={value} onChange={event => onChange(event.target.value)}>{options.map(option => <option key={option} value={option}>{display(option)}</option>)}</select></label>
}
