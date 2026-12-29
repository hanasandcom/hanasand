'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import RestartButtons from '../../vms/restartButtons'
import VmResourcePills from '../../vms/vmResourcePills'
import { vmActionStyle } from '../../vms/actionStyle'
import { ToolHistory } from './ToolHistory'
import { ChevronDown, Terminal, Search, UserRound } from 'lucide-react'

function PowerDot({ state = 'Unknown' }: { state?: string }) {
    const color = state.toLowerCase() === 'running' ? 'bg-ui-success'
        : ['stopped', 'offline', 'shut off'].includes(state.toLowerCase()) ? 'bg-ui-danger' : 'bg-ui-warning'
    return <span role='img' aria-label={state} title={state} className={`inline-block h-2 w-2 shrink-0 rounded-full ${color}`} />
}

export function activityRows(activities: unknown, pending?: boolean) {
    if (!Array.isArray(activities)) return { safe: [], labels: [] }
    const safe = activities.filter((activity): activity is SafeToolActivity => {
        if (!activity || typeof activity !== 'object') return false
        const item = activity as Record<string, unknown>
        return typeof item.id === 'string' && typeof item.label === 'string'
            && ['running', 'completed', 'error'].includes(String(item.state))
            && (item.targets === undefined || (Array.isArray(item.targets) && item.targets.every((target) => {
                if (!target || typeof target !== 'object') return false
                const row = target as Record<string, unknown>
                return typeof row.id === 'string' && typeof row.name === 'string'
                    && (row.type === 'vm' || row.type === 'host' || (row.type === 'repository' && /^[\w.-]+\/[\w.-]+$/.test(row.name) && !row.name.split('/').some(part => part === '.' || part === '..')))
                    && [row.services, row.installed].every(list => list === undefined || list === null ||
                        (Array.isArray(list) && list.every(value => typeof value === 'string')))
                    && [row.cpu, row.memory, row.owner, row.organization].every(value => value == null || typeof value === 'string')
                    && (row.os === undefined || typeof row.os === 'string')
                    && (row.state === undefined || typeof row.state === 'string')
            })))
    })
    // Completed transcripts can contain a stale running event from an earlier client.
    // The broker emits a generic start just before the shell issues its receipt.
    const labels = safe.filter((item, index) => !(safe[index + 1]?.execution && !item.execution &&
        (item.state !== 'error' || safe[index + 1].state === 'error') && /^Running (host|VM) command$/i.test(item.label)) && !item.id.startsWith('agent-') && item.id !== 'team-plan'
        && (item.state === 'error' || ((pending || item.state === 'completed')
            && (item.webActivity || !/^working on (?:your|the) request[.…]*$/i.test(item.label.trim())))))
    return { safe, labels }
}

export function ChatActivityResults({ activities, onSelectSuggestion, pending, children, rows, timer }: {
    rows?: ReturnType<typeof activityRows>
    timer?: React.ReactNode
    pending?: boolean
    children?: React.ReactNode
    activities: unknown
    onSelectSuggestion: (suggestion: string) => void
}) {
    const { safe, labels } = rows ?? activityRows(activities, pending)
    if (!safe.length) return children ?? null
    const targets = Array.from(new Map(safe.flatMap((activity) => activity.targets || [])
        .map((target) => [`${target.type}-${target.id}`, target])).values())
    if (!labels.length && (pending || !targets.length)) return children ?? null
    return <div className='mt-3 space-y-2'>
        {labels.length ? <ToolHistory labels={labels} timer={timer}>{children}</ToolHistory> : children}
        {!pending && targets.length ? <TargetResultList full={safe.some(item => item.id === 'inventory-units')} targets={targets} onSelectSuggestion={onSelectSuggestion} /> : null}
    </div>
}

function TargetResultList({ targets, full }: {
    full: boolean
    targets: NonNullable<SafeToolActivity['targets']>
    onSelectSuggestion: (suggestion: string) => void
}) {
    const [query, setQuery] = useState('')
    const repositories = targets.every(target => target.type === 'repository')
    const matchingTargets = useMemo(() => {
        const normalized = query.trim().toLowerCase()
        return normalized ? targets.filter((target) => (
            `${target.name} ${target.type} ${target.os || ''} ${target.services || ''} ${target.installed || ''} ${target.state || ''}`.toLowerCase().includes(normalized)
        )) : targets
    }, [query, targets])
    return <section aria-label={repositories ? 'Repositories' : 'Infrastructure results'} className='space-y-2'>
        <div className='flex items-center justify-between gap-3'>
            <h3 className='text-sm font-semibold text-ui-text'>{repositories ? 'Repositories' : 'Results'}</h3>
            <span className='text-xs text-ui-muted'>{matchingTargets.length} {matchingTargets.length === 1 ? 'item' : 'items'}</span>
        </div>
        {targets.length > 1 && <label className='flex h-9 items-center gap-2 rounded-lg border border-ui-border bg-ui-panel px-3 text-ui-muted'>
            <Search className='h-4 w-4 shrink-0' aria-hidden='true' />
            <input
                type='search'
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder='Search results'
                aria-label='Search results'
                className='min-w-0 flex-1 bg-transparent text-sm text-ui-text outline-none placeholder:text-ui-muted'
            />
        </label>}
        <div
            role='list'
            key={query}
            tabIndex={0}
            aria-label={repositories ? 'Repositories' : 'Virtual machines and hosts'}
            className={`space-y-2 overflow-y-auto overscroll-contain pr-1 ${targets.some(t => t.type === 'vm') ? 'max-h-[min(24rem,55vh)]' : 'max-h-[17.625rem]'}`}
        >
            {matchingTargets.map(target => target.type === 'vm'
                ? <VmResult key={target.id} target={target} full={full} />
                : <div role='listitem' key={target.type + target.id}
                    className='flex min-h-[3.125rem] items-center justify-between gap-2 rounded-xl border border-ui-border bg-ui-raised px-3'>
                    <div className='min-w-0'>
                        <div className='truncate text-sm font-medium text-ui-text'>{target.name}</div>
                        <div className='text-xs text-ui-muted'>{target.type === 'repository' ? 'Forgejo' : 'Host'}{target.state ? ' · ' + target.state : ''}</div>
                    </div>
                    <Link href={target.type === 'repository' ? 'https://git.hanasand.com/' + target.name : '/system/hosts'}
                        className='text-xs font-medium text-ui-primary hover:underline'>Open</Link>
                </div>)}
            {!matchingTargets.length ? <p className='py-4 text-center text-sm text-ui-muted'>No matching results.</p> : null}
        </div>
    </section>
}

export type SafeToolActivity = {
    id: string
    label: string
    state: string
    startedAt?: number
    endedAt?: number
    execution?: GptSocketMessage['execution']
    webActivity?: GptSocketMessage['webActivity']
    steps?: unknown
    targets?: Array<{ id: string, name: string, type: 'vm' | 'host' | 'repository', state?: string, owner?: string; organization?: string; os?: string; cpu?: string; memory?: string; services?: string[]; installed?: string[], canManage?: boolean }>
}

const apps: Record<string, string> = {
    docker: 'Docker', mongodb: 'MongoDB', mongod: 'MongoDB', nextjs: 'Next.js', nginx: 'Nginx',
    fastapi: 'FastAPI', redis: 'Redis', postgresql: 'PostgreSQL', postgres: 'PostgreSQL',
    mysql: 'MySQL', mariadb: 'MariaDB', apache2: 'Apache', httpd: 'Apache', caddy: 'Caddy',
    grafana: 'Grafana', prometheus: 'Prometheus', traefik: 'Traefik', rabbitmq: 'RabbitMQ',
    forgejo: 'Forgejo', jellyfin: 'Jellyfin', portainer: 'Portainer', nodejs: 'Node.js',
}

function vmApps({ services, installed, full }: { services?: string[], installed?: string[], full: boolean }) {
    const names = [...new Set((services || []).flatMap(value =>
        full ? [value] : value.toLowerCase().split(/[-_.@]/).map(key => apps[key]).filter(name => typeof name === 'string')
    ))].sort((a, b) => full ? a.localeCompare(b) : Object.values(apps).indexOf(a) - Object.values(apps).indexOf(b))
    const inactive = full ? (installed || []).filter(name => !names.includes(name)) : []
    return { names, inactive }
}

function VmResult({ target, full }: {
    target: NonNullable<SafeToolActivity['targets']>[number]
    full: boolean
}) {
    const [status, setStatus] = useState(target.state || 'unknown')
    const [error, setError] = useState('')
    const [open, setOpen] = useState(false)
    const { names, inactive } = vmApps({ services: target.services, installed: target.installed, full })
    const count = status.toLowerCase() === 'running' ? names.length + inactive.length : 0
    const path = '/vms/' + encodeURIComponent(target.id)
    const action = `${vmActionStyle} w-9 rounded-full text-ui-muted hover:text-ui-text`
    return <div role='listitem' className='rounded-3xl border border-ui-border bg-ui-raised px-3 py-2.5'>
        <div className='flex items-center gap-2'>
            <div className='min-w-0 flex-1'>
                <div className='@container'>
                    <div className='flex flex-wrap items-center gap-1.5'>
                        <div className={`flex min-w-0 max-w-full items-center gap-1.5 text-sm font-medium text-ui-text ${count ? '@min-[19rem]:max-w-[calc(100%-14rem)]' : '@min-[13rem]:max-w-[calc(100%-8rem)]'}`}>
                            <PowerDot state={status} />
                            <Link prefetch={false} href={path} title={target.name} className='truncate hover:underline'>{target.name}</Link>
                        </div>
                        {(target.cpu || target.memory) && <VmResourcePills cpu={target.cpu} memory={target.memory} />}
                        {count > 0 && <button type='button' aria-expanded={open} onClick={() => setOpen(!open)}
                            className='inline-flex shrink-0 items-center gap-1 rounded-lg border border-ui-border px-1.5 py-0.5 text-[11px] font-medium text-ui-muted tabular-nums hover:bg-ui-border/50 hover:text-ui-text'>
                            {count} {count === 1 ? 'service' : 'services'}
                            <ChevronDown aria-hidden size={12} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
                        </button>}
                    </div>
                </div>
                <div className='mt-1 flex items-center gap-1.5 text-xs text-ui-muted'>
                    {target.organization && <span className='truncate'>{target.organization}</span>}
                    {target.owner && <span className='flex min-w-0 items-center gap-1 border-l border-ui-border pl-1.5'>
                        <UserRound size={13} className='shrink-0' /><span className='truncate'>{target.owner}</span>
                    </span>}
                    {target.os && <span className='truncate'>{target.os}</span>}
                </div>
            </div>
            <div className='flex shrink-0 items-center gap-1 [&_button]:rounded-full [&_button]:border-ui-border [&_button]:bg-transparent'>
                <Link prefetch={false} href={path + '/console'} className={action} aria-label={`Open ${target.name} console`} title='Open console'>
                    <Terminal className='size-4' />
                </Link>
                {target.canManage === true && <RestartButtons vm={{ name: target.id, status, can_manage: true }}
                    onPowerChanged={setStatus} onFeedback={(message, tone) => setError(tone === 'error' ? message : '')} />}
            </div>
        </div>
        {open && count > 0 && <div className='mt-2 max-h-48 overflow-auto rounded-lg border border-ui-border px-2 text-xs'>
            {[...names, ...inactive].map(name => <div key={name} className='flex items-center justify-between gap-2 border-b border-ui-border py-1.5 last:border-0'>
                <span className='truncate' title={name}>{name}</span>
                {names.includes(name) ? <PowerDot state='Running' /> : <span className='text-ui-muted'>Installed</span>}
            </div>)}
        </div>}
        {error && <p role='alert' className='text-xs text-ui-danger'>{error}</p>}
    </div>
}
