'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Search } from 'lucide-react'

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
        {targets.length ? <TargetResultList targets={targets} onSelectSuggestion={onSelectSuggestion} /> : null}
    </div>
}

function TargetResultList({ targets, onSelectSuggestion }: {
    targets: NonNullable<SafeToolActivity['targets']>
    onSelectSuggestion: (suggestion: string) => void
}) {
    const [query, setQuery] = useState('')
    const repositories = targets.every(target => target.type === 'repository')
    const matchingTargets = useMemo(() => {
        const normalized = query.trim().toLowerCase()
        return normalized ? targets.filter((target) => (
            `${target.name} ${target.type} ${target.state || ''}`.toLowerCase().includes(normalized)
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
            className='max-h-[17.625rem] space-y-2 overflow-y-auto overscroll-contain pr-1'
        >
            {matchingTargets.map((target) => <div
                role='listitem'
                key={`${target.type}-${target.id}`}
                className='flex h-[3.125rem] flex-col justify-center rounded-xl border border-ui-border bg-ui-raised px-3'
            >
                <div title={target.name} className='truncate text-sm font-medium text-ui-text'>{target.name}</div>
                <div className='mt-0.5 flex items-center justify-between gap-3 text-xs text-ui-muted'>
                    <span>{target.type === 'vm' ? 'Virtual machine' : target.type === 'repository' ? 'Forgejo' : 'Host'}{target.state ? ` · ${target.state}` : ''}</span>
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
            </div>)}
            {!matchingTargets.length ? <p className='py-4 text-center text-sm text-ui-muted'>No matching results.</p> : null}
        </div>
    </section>
}

type SafeToolActivity = {
    id: string
    label: string
    state: string
    targets?: Array<{ id: string, name: string, type: 'vm' | 'host' | 'repository', state?: string, canManage?: boolean }>
}
