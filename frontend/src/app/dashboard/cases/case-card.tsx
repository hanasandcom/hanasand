import Link from '@/components/organizations/workspaceLink'
import { CalendarClock } from 'lucide-react'
import type { ReactNode } from 'react'
import { caseDetailHref } from './caseRoutes'
import { caseCardTime, date } from './caseDate'
import { humanReviewLabel } from './caseResolution'
import type { CaseRow } from './caseTypes'

export function CaseCard({ now, row, id, organizationId, selected, mergeSelectable, onSelected }: {
    now: number
    row: CaseRow
    id: string
    organizationId?: string
    selected: boolean
    mergeSelectable: boolean
    onSelected: (checked: boolean) => void
}) {
    const timestamp = row.updatedAt || row.createdAt
    const reviewLabel = humanReviewLabel(row.resolution)
    const severity = row.severity || row.priority
    const subjects = [row.actor, row.victimName || row.company].filter(Boolean)
    const resolution = row.resolution
        ? row.resolution.type === 'ai' ? 'AI resolved' : row.resolution.type === 'automation' ? 'Auto-resolved' : row.resolution.type === 'unknown' ? 'Resolver unknown' : `Resolved by ${row.resolution.actor || 'human'}`
        : undefined
    const status = row.status.toLowerCase()
    const statusTone = status === 'open' ? 'warning' : status === 'in_progress' ? 'primary' : status === 'escalated' ? 'danger' : ['resolved', 'closed'].includes(status) ? 'success' : 'neutral'
    const normalizedSeverity = (severity || '').toLowerCase()
    const severityTone = normalizedSeverity === 'critical' ? 'danger'
        : normalizedSeverity === 'high' ? 'warning'
            : normalizedSeverity === 'medium' ? 'success'
                : normalizedSeverity === 'low' ? 'primary' : 'neutral'

    return <article className='rounded-xl border border-ui-border bg-ui-raised/55 p-3 text-ui-text transition-colors hover:border-ui-primary/45'>
        <div className='flex min-w-0 items-start gap-2.5'>
            {(mergeSelectable || selected) && <input type='checkbox' aria-label={`Select ${row.title || row.id} for merge`} checked={selected} className='mt-1 h-4 w-4 shrink-0 accent-ui-primary' onChange={event => onSelected(event.target.checked)} />}
            <div className='min-w-0 flex-1'>
                <div className='flex flex-wrap items-start justify-between gap-x-3 gap-y-1'>
                    <Link className='min-w-0 flex-1 font-semibold leading-snug text-ui-text hover:text-ui-primary' href={caseDetailHref(id, undefined, row.organizationId || organizationId)}>{row.title || row.id}</Link>
                    <time dateTime={timestamp} title={date(timestamp)} className='inline-flex shrink-0 items-center gap-1 text-[11px] text-ui-muted'><CalendarClock className='h-3 w-3' aria-hidden='true' />{caseCardTime(timestamp, now)}</time>
                </div>
                {row.summary && <p className='mt-1.5 line-clamp-2 max-w-4xl wrap-break-word text-xs leading-relaxed text-ui-muted'>{row.summary}</p>}
                <div className='mt-2 flex flex-wrap items-center gap-1.5'>
                    {severity && <CasePill tone={severityTone}>{severity}</CasePill>}
                    <CasePill tone={statusTone}>{status.replaceAll('_', ' ')}</CasePill>
                    <CasePill tone='primary'>{(row.source || 'intelligence').replaceAll('_', ' ')}</CasePill>
                    <CasePill>{row.assignedOwner || 'Unassigned'}</CasePill>
                    {resolution && <CasePill tone='success'>{resolution}{reviewLabel && ` · ${reviewLabel}`}</CasePill>}
                </div>
                {subjects.length > 0 && <p className='mt-1.5 truncate text-[11px] text-ui-muted'>{subjects.join(' · ')}</p>}
            </div>
        </div>
    </article>
}

function CasePill({ children, tone = 'neutral' }: { children: ReactNode, tone?: 'neutral' | 'danger' | 'warning' | 'success' | 'primary' }) {
    const classes = {
        neutral: 'border-ui-border/80 bg-ui-panel text-ui-muted',
        danger: 'border-ui-danger/30 bg-ui-danger/10 text-ui-danger',
        warning: 'border-ui-warning/30 bg-ui-warning/10 text-ui-warning',
        success: 'border-ui-success/30 bg-ui-success/10 text-ui-success',
        primary: 'border-ui-primary/30 bg-ui-primary/10 text-ui-primary',
    }[tone]
    return <span className={`inline-flex max-w-full items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize leading-4 ${classes}`}>{children}</span>
}
