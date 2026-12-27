'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ChevronDown, Cpu, MemoryStick, Search } from 'lucide-react'

function PowerDot({ state = 'Unknown' }: { state?: string }) {
    const color = state.toLowerCase() === 'running' ? 'bg-ui-success'
        : ['stopped', 'offline', 'shut off'].includes(state.toLowerCase()) ? 'bg-ui-danger' : 'bg-ui-warning'
    return <span role='img' aria-label={state} title={state} className={`inline-block h-2 w-2 shrink-0 rounded-full ${color}`} />
}

export function ChatActivityResults({ activities, onSelectSuggestion }: {
    activities: unknown
    onSelectSuggestion: (suggestion: string) => void
}) {
    if (!Array.isArray(activities)) return null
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
                    && [row.cpu, row.memory].every(value => value == null || typeof value === 'string')
                    && (row.os === undefined || typeof row.os === 'string')
                    && (row.state === undefined || typeof row.state === 'string')
            })))
    })
    if (!safe.length) return null
    const targets = Array.from(new Map(safe.flatMap((activity) => activity.targets || [])
        .map((target) => [`${target.type}-${target.id}`, target])).values())
    // Completed transcripts can contain a stale running event from an earlier client.
    const labels = safe.filter(activity => activity.state === 'error' ||
        (activity.state === 'completed' && !/^working on (?:your|the) request[.…]*$/i.test(activity.label.trim())))
    if (!labels.length && !targets.length) return null
    return <div className='mt-4 space-y-2'>
        {labels.map((activity) => <div key={activity.id} className='text-xs text-ui-muted'>
            <span>{activity.state === 'error' && /^working on (?:your|the) request[.…]*$/i.test(activity.label.trim())
                ? 'Tool failed' : activity.label}</span>
            {activity.state === 'error' ? <span className='ml-2 text-ui-warning'>Needs attention</span> : null}
        </div>)}
        {targets.length ? <TargetResultList full={safe.some(item => item.id === 'inventory-units')} targets={targets} onSelectSuggestion={onSelectSuggestion} /> : null}
    </div>
}

function TargetResultList({ targets, onSelectSuggestion, full }: {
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
        <label className='flex h-9 items-center gap-2 rounded-lg border border-ui-border bg-ui-panel px-3 text-ui-muted'>
            <Search className='h-4 w-4 shrink-0' aria-hidden='true' />
            <input
                type='search'
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder='Search results'
                aria-label='Search results'
                className='min-w-0 flex-1 bg-transparent text-sm text-ui-text outline-none placeholder:text-ui-muted'
            />
        </label>
        <div
            role='list'
            key={query}
            tabIndex={0}
            aria-label={repositories ? 'Repositories' : 'Virtual machines and hosts'}
            className='max-h-[calc(5*3.125rem+2rem)] space-y-2 overflow-y-auto overscroll-contain pr-1'
        >
            {matchingTargets.map((target) => <div
                role='listitem'
                key={`${target.type}-${target.id}`}
                className='flex min-h-[3.125rem] py-1 flex-col justify-center rounded-xl border border-ui-border bg-ui-raised px-3'
            >
                <div className='flex items-center gap-2 text-sm font-medium text-ui-text'>
                    {target.type === 'vm' ? <PowerDot state={target.state} /> : null}
                    <span title={target.name} className='truncate'>{target.name}</span>
                </div>
                <div className='mt-0.5 flex items-center justify-between gap-3 text-xs text-ui-muted'>
                    {target.type === 'vm'
                        ? <span className='flex min-w-0 flex-wrap items-center gap-x-2 pl-4'>
                            {target.os}
                            {target.cpu && <span className='inline-flex items-center gap-1' title={target.cpu}>
                                <Cpu size={12} />{target.cpu.includes(',') && /^[0-9,]+$/.test(target.cpu) ? target.cpu.split(',').length : target.cpu} CPU
                            </span>}
                            {target.memory && <span className='inline-flex items-center gap-1'><MemoryStick size={12} />{target.memory} RAM</span>}
                        </span>
                        : <span>{target.type === 'repository' ? 'Forgejo' : 'Host'}{target.state ? ` · ${target.state}` : ''}</span>}
                    <div className='flex shrink-0 items-center gap-3'>
                        {target.type === 'vm' && target.canManage ? <button
                            type='button'
                            onClick={() => onSelectSuggestion(`Manage ${target.type} ${target.name}`)}
                            className='font-medium text-ui-primary hover:underline'
                        >Manage with AI</button> : null}
                        <Link
                            href={target.type === 'repository' ? 'https://git.hanasand.com/' + target.name : target.type === 'vm' ? `/vms/${encodeURIComponent(target.id)}` : '/system/hosts'}
                            className='font-medium text-ui-primary hover:underline'
                        >Open</Link>
                    </div>
                </div>
                {target.type === 'vm' && <VmApps services={target.services} installed={target.installed} full={full} />}
            </div>)}
            {!matchingTargets.length ? <p className='py-4 text-center text-sm text-ui-muted'>No matching results.</p> : null}
        </div>
    </section>
}

type SafeToolActivity = {
    id: string
    label: string
    state: string
    targets?: Array<{ id: string, name: string, type: 'vm' | 'host' | 'repository', state?: string, os?: string; cpu?: string; memory?: string; services?: string[]; installed?: string[], canManage?: boolean }>
}

const apps: Record<string, string> = {
    docker: 'Docker', mongodb: 'MongoDB', mongod: 'MongoDB', nextjs: 'Next.js', nginx: 'Nginx',
    fastapi: 'FastAPI', redis: 'Redis', postgresql: 'PostgreSQL', postgres: 'PostgreSQL',
    mysql: 'MySQL', mariadb: 'MariaDB', apache2: 'Apache', httpd: 'Apache', caddy: 'Caddy',
    grafana: 'Grafana', prometheus: 'Prometheus', traefik: 'Traefik', rabbitmq: 'RabbitMQ',
    forgejo: 'Forgejo', jellyfin: 'Jellyfin', portainer: 'Portainer', nodejs: 'Node.js',
}

function VmApps({ services, installed, full }: { services?: string[], installed?: string[], full: boolean }) {
    const [open, setOpen] = useState(false)
    const names = [...new Set((services || []).flatMap(value =>
        full ? [value] : value.toLowerCase().split(/[-_.@]/).map(key => apps[key]).filter(name => typeof name === 'string')
    ))].sort((a, b) => full ? a.localeCompare(b) : Object.values(apps).indexOf(a) - Object.values(apps).indexOf(b))
    const inactive = full ? (installed || []).filter(name => !names.includes(name)) : []
    if (!names.length && !inactive.length) return null
    const preview = names.slice(0, 4).join(' · ')
    return <div className='mt-1 min-w-0 pl-4 text-xs'>
        <button type='button' aria-expanded={open} onClick={() => setOpen(!open)}
            className='flex max-w-full items-center gap-2 rounded-lg border border-ui-border bg-ui-raised px-2 py-1 text-ui-muted transition-colors hover:bg-ui-border/50 hover:text-ui-text'>
            <span className='truncate'>{full ? 'All services' : preview}</span>
            {!full && names.length > 4 && <span>+{names.length - 4}</span>}
            <ChevronDown aria-hidden size={14} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
        {open && <div className='mt-1 max-h-48 overflow-auto rounded-lg border border-ui-border px-2'>
            {[...names, ...inactive].map(name => <div key={name} className='flex items-center justify-between gap-2 border-b border-ui-border py-1.5 last:border-0'>
                <span className='truncate' title={name}>{name}</span>
                {names.includes(name) ? <PowerDot state='Running' /> : <span className='text-ui-muted'>Installed</span>}
            </div>)}
        </div>}
    </div>
}
