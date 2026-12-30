'use client'

import { correlateFindings } from './correlations'
import { AskAboutResource } from '@/components/dashboard/AskAboutResource'
import { investigationDomain, investigationTerm } from '@/components/ti/investigation'
import { useState } from 'react'
import { Loader2 } from 'lucide-react'
import Link from '@/components/organizations/workspaceLink'
import type { DwmActorOverview } from '@/utils/dwm/product'
import { customerAlertSummary, safeEvidenceExcerpt } from '@/utils/dwm/display'
import { actorProfileHref } from '@/utils/ti/actorProfileRoute'
import { matchesSearchQuery } from '../searchText'
import { stateLabel } from './case-format'
import type { DwmDataHealth, PortalAlert } from './findings'

const panel = 'min-w-0 rounded-lg border border-ui-border bg-ui-panel'
const control = 'rounded-md border border-ui-border bg-ui-canvas px-3 py-2 text-sm text-ui-text'
const link = 'text-sm font-semibold text-ui-primary underline-offset-2 hover:underline'
const pageSize = 20
const needsReview = (alert: PortalAlert) => !['resolved', 'closed', 'false_positive', 'suppressed'].includes(alert.reviewState) && alert.deliveryState !== 'muted'
function Timestamp({ value }: { value?: string }) {
    if (!value || !Number.isFinite(Date.parse(value))) return <span>Not recorded</span>
    return <time dateTime={value}>{new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(new Date(value))} UTC</time>
}

function LoadState({ state, subject, onRetry }: { state: string, subject: string, onRetry: () => void }) {
    if (state === 'live') return null
    return <div role={state === 'error' ? 'alert' : 'status'} className='p-4 text-sm text-ui-muted'>
        {state === 'error' ? <>{subject} could not be loaded. <button onClick={onRetry} className={link}>Retry</button></> : `Loading ${subject.toLowerCase()}…`}
    </div>
}

function Pages({ count, page, setPage }: { count: number, page: number, setPage: (page: number) => void }) {
    if (count <= pageSize) return null
    return <nav aria-label='Results pages' className='flex items-center justify-between gap-3 border-t border-ui-border p-3 text-sm'>
        <button className={control} disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
        <span>{page * pageSize + 1}–{Math.min((page + 1) * pageSize, count)} of {count}</span>
        <button className={control} disabled={(page + 1) * pageSize >= count} onClick={() => setPage(page + 1)}>Next</button>
    </nav>
}

export function MonitoringOverview({ alerts, initialQuery = '', dataHealth, organizationId, initialAlertId, actionMessage, onRefresh, caseHref }: {
    initialQuery?: string
    alerts: PortalAlert[]
    dataHealth: DwmDataHealth
    organizationId?: string
    initialAlertId?: string
    actionMessage: { ok: boolean, text: string } | null
    onRefresh: () => void
    caseHref: (alert: PortalAlert) => string | undefined
}) {
    const [filter, setFilter] = useState('all')
    const [query, setQuery] = useState(initialQuery)
    const [page, setPage] = useState(0)
    const rows = alerts.filter(alert => (filter === 'all' || needsReview(alert)) && [alert.company, alert.actor, alert.matchedTerm.value].some(value => matchesSearchQuery(value, query)))
        .sort((a, b) => (Date.parse(b.lastSeenAt || b.firstSeenAt) || 0) - (Date.parse(a.lastSeenAt || a.firstSeenAt) || 0))
    const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1))
    const scopedHref = (path: string) => organizationId ? `${path}?organizationId=${encodeURIComponent(organizationId)}` : path
    if (dataHealth.alerts.state === 'fallback' || dataHealth.alerts.state === 'missing') {
        return <main role='status' aria-label='Loading' aria-busy='true' className='site-loading-screen'>
            <Loader2 className='site-loading-icon' aria-hidden='true' />
        </main>
    }
    const matches = correlateFindings(rows)
    const empty = dataHealth.alerts.state === 'live' && alerts.length === 0
    return <div className='grid min-w-0 gap-y-4' data-dwm-overview>
        {dataHealth.alerts.state === 'live' && matches.length > 0 && <details className='border-y border-ui-border py-3 text-sm'>
            <summary className='cursor-pointer font-medium'>Actor matches · {matches.length}</summary>
            <div className='mt-2 max-h-72 overflow-auto'>
                {matches.map((group,index) => <div key={index} className='flex flex-wrap items-center gap-3 py-2'>
                    <button className='min-w-0 truncate' onClick={() => { setQuery(group.subject); setPage(0) }}>{group.subject}</button>
                    <Link className={link} href={actorProfileHref(group.actor)}>{group.actor}</Link>
                    <span className='ml-auto text-xs text-ui-muted'>{group.ids.size} findings · {group.captures.size} records</span>
                </div>)}
            </div>
        </details>}
        <section className={panel}>
            <LoadState state={dataHealth.alerts.state} subject='Findings' onRetry={onRefresh} />
            {actionMessage && <p role={actionMessage.ok ? 'status' : 'alert'} className={`p-4 text-sm ${actionMessage.ok ? 'text-ui-text' : 'text-ui-text'}`}>{actionMessage.text}</p>}
            <header className={'flex flex-wrap items-center justify-between gap-3 p-4 ' + (empty ? '' : 'border-b border-ui-border')}>
                <div className='flex min-w-0 flex-1 items-center text-left'>
                    {empty ? <p className='font-semibold text-ui-text'>No recent findings</p> : <>
                        <h2 className='font-semibold text-ui-text'>Recent findings</h2>
                        {dataHealth.alerts.state === 'live' && <p className='mt-1 text-sm text-ui-muted'>{alerts.length} findings</p>}
                    </>}
                </div>
                <div className='flex flex-wrap gap-2'>
                    <input
                        aria-label='Search findings'
                        placeholder='Company, domain, or actor'
                        className={`${control} min-w-0 max-w-full`}
                        value={query}
                        onChange={event => { setQuery(event.target.value); setPage(0) }}
                    />
                    <select
                        aria-label='Filter findings'
                        className={control}
                        value={filter}
                        onChange={event => { setFilter(event.target.value); setPage(0) }}
                    >
                        <option value='all'>All findings</option>
                        <option value='review'>Needs review</option>
                    </select>
                    <button onClick={onRefresh} className={control}>Refresh</button>
                </div>
            </header>
            {dataHealth.alerts.state === 'live' && alerts.length > 0 && !rows.length && <p className='p-6 text-sm text-ui-muted'>No findings match this filter.</p>}
            {dataHealth.alerts.state === 'live' && <div className='divide-y divide-ui-border'>{rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(alert => {
                const href = caseHref(alert)
                const evidence = alert.evidence || []
                const domain = investigationDomain(alert.matchedTerm.value)
                const subject = investigationTerm(alert.company) || investigationTerm(alert.matchedTerm.value)
                return <article key={alert.id} className='min-w-0 p-4' data-finding-id={alert.id}>
                    <div className='flex flex-wrap items-start justify-between gap-3'>
                        <div className='min-w-0'><h3 className='wrap-break-word font-semibold text-ui-text'>{alert.company || alert.matchedTerm.value}</h3><p className='mt-1 text-xs text-ui-muted'>Matched {alert.matchedTerm.value} · {stateLabel(alert.severity)} · {stateLabel(alert.reviewState)}</p></div>
                        {href ? <Link href={href} className={link}>Open case</Link> : <span className='text-sm text-ui-muted'>No case yet</span>}
                    </div>
                    <p className='mt-2 wrap-break-word text-sm leading-6 text-ui-text'>{customerAlertSummary(alert)}</p>
                    <p className='mt-2 text-xs text-ui-muted'>{alert.matchTiming?.kind === 'new_evidence' ? 'New observation' : alert.matchTiming?.kind === 'historical_backfill' ? 'Historical match' : 'Observation'} · <Timestamp value={alert.evidenceSummary?.lastObservedAt || alert.lastSeenAt || alert.firstSeenAt} /> · {evidence.length} evidence records</p>
                    <details className='mt-3' open={initialAlertId === alert.id || undefined}>
                        <summary className={`${link} cursor-pointer`}>Investigate finding</summary>
                        <p className='mt-3 text-sm text-ui-muted'>{alert.recommendedAction}</p>
                        {alert.actor && <Link className={`${link} mt-2 inline-block`} href={actorProfileHref(alert.actor)}>Open {alert.actor} profile</Link>}
                        <div className='mt-3 flex flex-wrap items-center gap-4'>
                            <AskAboutResource question='Help me triage this exposure and identify missing evidence.' facts={{ subject, severity: alert.severity, evidenceCount: evidence.length }} />
                            {domain && <Link className={link} href={`/sandbox?domain=${domain}`}>Open in sandbox</Link>}
                            {!href && subject && <Link className={link} href={`/cases?investigate=${encodeURIComponent(subject)}`}>Draft case</Link>}
                            <Link className={link} href={`/findings/delivery?alert=${encodeURIComponent(alert.id)}${organizationId ? '&org=' + encodeURIComponent(organizationId) : ''}`}>Delivery history</Link>
                        </div>
                        {!evidence.length && <p className='mt-3 text-sm text-ui-muted'>No retained evidence is attached to this finding.</p>}
                        <ul className='mt-3 grid gap-3'>{evidence.map(item => <li key={item.id} className='min-w-0 rounded-md border border-ui-border bg-ui-canvas p-3'>
                            <p className='text-sm font-semibold text-ui-text'>{item.sourceName} <span className='font-normal text-ui-muted'>· {stateLabel(item.captureMode)}</span></p>
                            <p className='mt-1 text-xs text-ui-muted'>Observed: <Timestamp value={item.observedAt || item.firstSeenAt || item.provenance?.publishedAt} /></p>
                            <p className='mt-1 text-xs text-ui-muted'>Collected: <Timestamp value={item.provenance?.collectedAt} /></p>
                            <blockquote className='mt-2 wrap-break-word text-sm leading-6 text-ui-text'>{safeEvidenceExcerpt(item.excerpt)}</blockquote>
                            {item.provenance?.captureId && <p className='mt-2 break-all text-xs text-ui-muted'>Capture: {item.provenance.captureId}</p>}
                            {item.contentHash && <p className='mt-1 break-all font-mono text-xs text-ui-muted'>Hash: {item.contentHash}</p>}
                        </li>)}</ul>
                    </details>
                </article>
            })}</div>}
            <Pages count={rows.length} page={currentPage} setPage={setPage} />
        </section>
        <Link className='text-sm font-normal text-ui-primary underline-offset-2 hover:underline' href={scopedHref('/findings/actors')}>Browse monitored actors</Link>
    </div>
}

export function ActorDirectory({ actors, state, onRetry, query = '' }: { actors: DwmActorOverview[], state: string, onRetry: () => void, query?: string }) {
    const [page, setPage] = useState(0)
    const rows = actors.filter(actor => [actor.actor, ...actor.aliases].some(name => matchesSearchQuery(name, query)))
    const currentPage = Math.min(page, Math.max(0, Math.ceil(rows.length / pageSize) - 1))
    return <section>
        <LoadState state={state} subject='Actor profiles' onRetry={onRetry} />
        {state === 'live' && <>
            {!rows.length && <p className='p-4 text-sm text-ui-muted'>{actors.length ? 'No actors match this search.' : 'No actor profiles are linked to this monitoring scope yet.'}</p>}
            <ul className='divide-y divide-ui-border'>{rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(actor => <li key={actor.actor} className='flex flex-wrap items-center justify-between gap-3 p-4'>
                <div className='min-w-0'><Link className={`${link} wrap-break-word`} href={actorProfileHref(actor.actor)}>{actor.actor}</Link><p className='mt-1 text-xs text-ui-muted'>{actor.sourceCount} sources · {actor.captureCount} captures · {actor.captureCount ? 'Recorded observations' : 'No captured observations'}</p><p className='mt-1 text-xs text-ui-muted'>Latest observation: <Timestamp value={actor.latestSeenAt} /></p>{actor.sourceFamilies.includes('darkweb_metadata') && <p className='mt-1 text-xs text-ui-muted'>Includes metadata-only sources</p>}</div>
                <Link className={link} href={actorProfileHref(actor.actor)} aria-label={`Open ${actor.actor} profile`}>Open profile</Link>
            </li>)}</ul>
            <Pages count={rows.length} page={currentPage} setPage={setPage} />
        </>}
    </section>
}
