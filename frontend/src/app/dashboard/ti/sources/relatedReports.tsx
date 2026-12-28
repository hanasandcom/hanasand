'use client'

import { useState } from 'react'

type Group = {
    id: string
    victim: string
    actor: string
    reports: { id: string, source: string, date: string }[]
}
export type GroupSnapshot = { generatedAt: string, groups: Group[] }

const pageSize = 20

export function filterGroups(groups: Group[], query: string) {
    const needle = query.trim().toLowerCase()
    if (!needle) return groups
    return groups.filter(g => [g.victim, g.actor, ...g.reports.map(r => r.source)]
        .some(value => value.toLowerCase().includes(needle)))
}

export default function RelatedReports({ snapshot }: { snapshot: GroupSnapshot }) {
    const [query, search] = useState('')
    const [first, move] = useState(0)
    const groups = filterGroups(snapshot.groups, query)
    const end = Math.min(first + pageSize, groups.length)
    return <>
        <div className='my-3 flex flex-wrap items-center gap-3'>
            <input type='search' aria-label='Search reports' placeholder='Victim, actor or source'
                className='mr-auto rounded-md border border-ui-border bg-ui-panel px-3 py-2'
                value={query} onChange={event => { search(event.target.value); move(0) }} />
            <span className='text-ui-muted'>Updated {new Date(snapshot.generatedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC</span>
        </div>
        <p className='mb-3 text-ui-muted'>Reported claims · Grouped by incident</p>
        <div className='max-h-[54vh] overflow-auto'>
            {groups.slice(first, end).map(group => <details key={group.id} className='border-t border-ui-border py-3'>
                <summary className='cursor-pointer [overflow-wrap:anywhere]'>
                    <strong>{group.victim || 'Unknown victim'}</strong> · {group.actor || 'Unknown actor'} · {group.reports.length} reports
                </summary>
                <ul className='mt-2 pl-4 text-ui-muted'>
                    {group.reports.map(report => <li key={report.id} className='flex justify-between gap-2 py-1'>
                        <span className='[overflow-wrap:anywhere]'>{report.source}</span>
                        <time className='shrink-0 tabular-nums'>{report.date.slice(0, 10) || '—'}</time>
                    </li>)}
                </ul>
            </details>)}
        </div>
        <div className='mt-3 flex items-center gap-4'>
            <span className='mr-auto'>{groups.length ? (first + 1) + '–' + end + ' of ' + groups.length : 'No matches'}</span>
            <button className='disabled:opacity-50' disabled={!first} onClick={() => move(first - pageSize)}>Previous</button>
            <button className='disabled:opacity-50' disabled={end >= groups.length} onClick={() => move(end)}>Next</button>
        </div>
    </>
}
