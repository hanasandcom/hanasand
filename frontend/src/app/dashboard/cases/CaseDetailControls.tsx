'use client'

import {
    Activity,
    CheckCircle2,
    ChevronDown,
    Clock3,
    Flag,
    History,
    Play,
    RotateCcw,
    Settings2,
} from 'lucide-react'
import { requiresHumanReview } from './caseResolution'
import { caseTabs, type CaseTab, type MonitoringCase } from './monitoringCaseTypes'

const iconButton = [
    'inline-flex size-9 shrink-0 items-center justify-center rounded-full border',
    'border-ui-border text-ui-muted transition-colors hover:bg-ui-canvas hover:text-ui-text',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-primary',
    'disabled:cursor-not-allowed disabled:opacity-40',
].join(' ')
const severitySelect = [
    'max-w-20 appearance-none bg-transparent pr-4 text-xs font-medium',
    'capitalize text-ui-text outline-none',
].join(' ')
const severityControl = [
    'relative inline-flex h-8 items-center gap-1.5 rounded-full border',
    'border-ui-border bg-ui-canvas px-2.5 text-xs text-ui-muted',
].join(' ')
const caseTabBase = [
    'inline-flex h-9 shrink-0 items-center gap-2 rounded-full px-3 text-sm',
    'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ui-primary',
].join(' ')

export function CaseControls({ item, busy, save, setTab, setResolving }: {
    item: MonitoringCase
    busy: boolean
    save: (change: Record<string, unknown>) => void
    setTab: (tab: CaseTab) => void
    setResolving: (resolving: boolean) => void
}) {
    const finished = ['closed', 'resolved'].includes(item.status)
    const statusTone = item.status === 'open'
        ? 'border-ui-warning/30 bg-ui-warning/10 text-ui-warning'
        : item.status === 'in_progress'
            ? 'border-ui-primary/30 bg-ui-primary/10 text-ui-primary'
            : 'border-ui-success/30 bg-ui-success/10 text-ui-success'
    const dotTone = item.status === 'open'
        ? 'bg-ui-warning'
        : item.status === 'in_progress'
            ? 'bg-ui-primary'
            : 'bg-ui-success'
    return <div className='flex max-w-full flex-wrap items-center gap-2'>
        <span className={`inline-flex h-8 items-center gap-2 rounded-full border px-3 text-xs font-medium capitalize ${statusTone}`}>
            <span aria-hidden='true' className={`size-1.5 rounded-full ${dotTone}`} />
            {item.status.replaceAll('_', ' ')}
        </span>
        <label className={severityControl}>
            <Flag size={14} aria-hidden='true' />
            <span className='sr-only'>Severity</span>
            <select
                aria-label='Severity'
                className={severitySelect}
                value={item.severity}
                disabled={busy || item.canManage === false}
                onChange={event => void save({ severity: event.target.value })}
            >
                {['low', 'medium', 'high', 'critical'].map(value => (
                    <option key={value} value={value}>{value}</option>
                ))}
            </select>
            <ChevronDown
                size={12}
                aria-hidden='true'
                className='pointer-events-none absolute right-2 text-ui-muted'
            />
        </label>
        <div className='flex items-center gap-1'>
            {finished ? (
                <button
                    className={iconButton}
                    aria-label='Reopen case'
                    title='Reopen case'
                    disabled={busy || item.canManage === false}
                    onClick={() => void save({ status: 'open' })}
                >
                    <RotateCcw size={17} aria-hidden='true' />
                </button>
            ) : <>
                <button
                    className={iconButton}
                    aria-label={item.status === 'in_progress'
                        ? 'Set case as open'
                        : 'Start case progress'}
                    title={item.status === 'in_progress' ? 'Set as open' : 'Start progress'}
                    disabled={busy || item.canManage === false}
                    onClick={() => void save({
                        status: item.status === 'in_progress' ? 'open' : 'in_progress',
                    })}
                >
                    <Play size={16} aria-hidden='true' />
                </button>
                <button
                    className={iconButton}
                    aria-label='Resolve case'
                    title='Resolve case'
                    disabled={busy || item.canManage === false}
                    onClick={() => { setTab('overview'); setResolving(true) }}
                >
                    <CheckCircle2 size={18} aria-hidden='true' />
                </button>
            </>}
            {item.resolution?.id && requiresHumanReview(item.resolution) && (
                <button
                    className={iconButton}
                    aria-label='Confirm resolution'
                    title='Confirm resolution'
                    disabled={busy || item.canManage === false}
                    onClick={() => void save({ confirmResolutionId: item.resolution!.id })}
                >
                    <CheckCircle2 size={18} aria-hidden='true' />
                </button>
            )}
        </div>
    </div>
}

const tabIcons = { overview: Activity, history: History, events: Clock3, settings: Settings2 }

export function CaseTabs({ item, tab, setTab }: {
    item: MonitoringCase
    tab: CaseTab
    setTab: (tab: CaseTab) => void
}) {
    return <div
        role='tablist'
        aria-label='Case views'
        className='flex gap-1 overflow-x-auto border-b border-ui-border px-3 py-2 sm:px-4'
    >
        {caseTabs.map(value => {
            const Icon = tabIcons[value]
            const selected = tab === value
            const eventCount = item.eventTotal ?? item.occurrences
            const label = value === 'events'
                ? `Events (${eventCount})`
                : value[0].toUpperCase() + value.slice(1)
            const tabTone = selected
                ? 'bg-ui-canvas font-semibold text-ui-text'
                : 'text-ui-muted hover:bg-ui-canvas/60 hover:text-ui-text'
            return <button
                key={value}
                id={`case-tab-${value}`}
                role='tab'
                aria-selected={selected}
                aria-controls={`case-panel-${value}`}
                tabIndex={selected ? 0 : -1}
                onKeyDown={event => {
                    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
                    event.preventDefault()
                    const index = caseTabs.indexOf(value)
                    const nextIndex = event.key === 'Home' ? 0
                        : event.key === 'End' ? caseTabs.length - 1
                            : (index + (event.key === 'ArrowRight' ? 1 : -1) + caseTabs.length)
                                % caseTabs.length
                    const next = caseTabs[nextIndex]
                    setTab(next)
                    document.getElementById(`case-tab-${next}`)?.focus()
                }}
                className={`${caseTabBase} ${tabTone}`}
                aria-label={value === 'events' ? label : undefined}
                onClick={() => setTab(value)}
            >
                <Icon size={15} aria-hidden='true' />
                {value === 'events' ? <>
                    <span>Events</span>
                    <span
                        aria-hidden='true'
                        className='inline-flex min-w-5 items-center justify-center rounded-full border border-ui-border bg-ui-panel px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums text-ui-muted'
                    >
                        {eventCount}
                    </span>
                </> : <span>{label}</span>}
            </button>
        })}
    </div>
}
