'use client'

import { SandboxCaseEvidence } from './SandboxCaseEvidence'

import IncidentReport from './incidentReport'
import { AskAboutResource } from '@/components/dashboard/AskAboutResource'
import Link from '@/components/organizations/workspaceLink'
import { ArrowLeft } from 'lucide-react'
import { useEffect, useState } from 'react'
import { MonitoringCaseComments } from './MonitoringCaseComments'
import { CaseControls, CaseTabs } from './CaseDetailControls'
import { MonitoringCaseOverview } from './MonitoringCaseOverview'
import { MonitoringCaseSecondaryPanels } from './MonitoringCaseSecondaryPanels'
import { caseEndpoint, mergeCaseEvents, type CaseTab, type MonitoringCase } from './monitoringCaseTypes'

export type { MonitoringCase } from './monitoringCaseTypes'

const severityColor: Record<string, string> = {
    low: 'var(--ui-muted)',
    medium: 'var(--ui-success)',
    high: 'var(--ui-warning)',
    critical: 'var(--ui-danger)',
}
const backButton = [
    'inline-flex size-9 shrink-0 items-center justify-center rounded-full border',
    'border-ui-border text-ui-muted transition-colors hover:bg-ui-canvas hover:text-ui-text',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-primary',
].join(' ')
export function MonitoringCaseDetail({ caseId, organizationId }: { caseId: string, organizationId?: string }) {
    const [tab, setTab] = useState<CaseTab>('overview')
    const [loadingEvents, setLoadingEvents] = useState(false)
    const [item, setItem] = useState<MonitoringCase | null>(null)
    const [error, setError] = useState('')
    const [revision, setRevision] = useState(0)
    const [busy, setBusy] = useState(false)
    const [comment, setComment] = useState('')
    const [notice, setNotice] = useState('')
    const [resolving, setResolving] = useState(false)
    const [aiAssisted, setAiAssisted] = useState(false)
    const [commentsOpen, setCommentsOpen] = useState(false)
    const [commentFiltersOpen, setCommentFiltersOpen] = useState(false)
    const [commentSearch, setCommentSearch] = useState('')
    const [hideAutomatedComments, setHideAutomatedComments] = useState(false)
    const endpoint = caseEndpoint(caseId, organizationId)
    const comments = item?.comments || []

    useEffect(() => {
        setCommentsOpen(false)
        setCommentFiltersOpen(false)
        setCommentSearch('')
        setHideAutomatedComments(false)
    }, [endpoint])

    useEffect(() => {
        const controller = new AbortController()
        setItem(null)
        setTab('overview')
        setComment('')
        setError('')
        fetch(endpoint, { cache: 'no-store', signal: controller.signal }).then(async response => {
            const payload = await response.json()
            if (!response.ok) throw new Error(typeof payload.error === 'string' ? payload.error : 'Case unavailable.')
            setItem(payload.case)
        }).catch(error => { if (!controller.signal.aborted) setError(error.message) })
        return () => controller.abort()
    }, [endpoint, revision])

    async function save(change: Record<string, unknown>) {
        if (item?.canManage === false) return
        setBusy(true)
        setError('')
        setNotice('')
        try {
            const response = await fetch(endpoint, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) })
            if (!response.ok) {
                const payload = await response.json()
                throw new Error(payload.error || 'Could not save changes.')
            }
            const refreshed = await fetch(endpoint, { cache: 'no-store' })
            if (!refreshed.ok) throw new Error('Changes saved, but the case could not be refreshed. Retry to reload it.')
            setItem((await refreshed.json()).case)
            if ('comment' in change) setComment('')
            setResolving(false)
            setAiAssisted(false)
            setNotice('Changes saved.')
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not save changes.')
        } finally {
            setBusy(false)
        }
    }

    async function moreEvents() {
        if (!item || loadingEvents) return
        setLoadingEvents(true)
        try {
            const page = (item.eventPage || 0) + 1
            const snapshot = item.eventSnapshot || new Date().toISOString()
            const response = await fetch(`${endpoint}&eventsPage=${page}&eventsAt=${encodeURIComponent(snapshot)}`, { cache: 'no-store' })
            if (!response.ok) throw new Error('Could not load more events. Try again.')
            const next = (await response.json()).case as MonitoringCase
            setItem(current => current?.id === item.id ? mergeCaseEvents(current, next) : current)
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Could not load events.')
        } finally {
            setLoadingEvents(false)
        }
    }

    return <article className='min-w-0 overflow-hidden rounded-xl border border-ui-border bg-ui-panel text-ui-text'>
        <div aria-hidden='true' className='h-1.5' style={{ backgroundColor: severityColor[item?.severity ?? ''] ?? 'transparent' }} />
        <header className='grid gap-3 border-b border-ui-border px-4 py-3 sm:px-5'>
            <div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2'>
                <Link
                    aria-label='Back to cases'
                    title='Back to cases'
                    className={backButton}
                    href={`/cases${organizationId ? `?organizationId=${encodeURIComponent(organizationId)}` : ''}`}
                >
                    <ArrowLeft size={17} aria-hidden='true' />
                </Link>
                <h1 className='min-w-0 flex-1 wrap-break-word text-xl font-semibold leading-tight sm:text-2xl'>
                    {item?.title || caseId}
                </h1>
                {item && <AskAboutResource question='Summarize this incident and suggest what to verify next.' facts={{ title: item.title, occurrences: item.occurrences, lastSeen: item.lastSeenAt }} />}
                {item && <CaseControls item={item} busy={busy} save={save} setTab={setTab} setResolving={setResolving} />}
            </div>
            <p role='status' className='sr-only'>{busy ? 'Saving…' : notice}</p>
            {error && <div role='alert' className='text-sm text-ui-text'>{error} <button className='underline' disabled={busy} onClick={() => setRevision(value => value + 1)}>Retry</button></div>}
        </header>
        {!item && !error && <p className='p-6'>Loading case…</p>}
        {item && <>
            <CaseTabs item={item} tab={tab} setTab={setTab} />
            <div id='case-panel-overview' role='tabpanel' aria-labelledby='case-tab-overview' hidden={tab !== 'overview'}>
                <SandboxCaseEvidence notes={[item.summary,...comments.map(c=>c.body)]}/>
                <IncidentReport item={item} />
                <MonitoringCaseOverview item={item} caseId={caseId} organizationId={organizationId} resolving={resolving} comment={comment} setComment={setComment} aiAssisted={aiAssisted} setAiAssisted={setAiAssisted} busy={busy} setResolving={setResolving} save={save} />
                <MonitoringCaseComments item={item} comments={comments} comment={comment} setComment={setComment} busy={busy} save={save} commentsOpen={commentsOpen} setCommentsOpen={setCommentsOpen} commentFiltersOpen={commentFiltersOpen} setCommentFiltersOpen={setCommentFiltersOpen} commentSearch={commentSearch} setCommentSearch={setCommentSearch} hideAutomatedComments={hideAutomatedComments} setHideAutomatedComments={setHideAutomatedComments} />
            </div>
            <MonitoringCaseSecondaryPanels item={item} tab={tab} busy={busy} loadingEvents={loadingEvents} save={save} moreEvents={() => void moreEvents()} />
        </>}
    </article>
}
