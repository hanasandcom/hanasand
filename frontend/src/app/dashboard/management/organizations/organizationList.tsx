'use client'

import AdoptionPanel from './adoptionPanel'
import { cohort, type Segment } from './adoption'
import Link from 'next/link'
import { ArrowLeftRight, Search, X } from 'lucide-react'
import { useRef, useState } from 'react'
import SortIndicator from '@/components/dashboard/sort-indicator'
import { DashboardTable } from 'hanasand/dashboard'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { filterRowsByQueryAndStatus } from '@/app/organizations/model/filterRows'
import { useManagementSearchShortcut } from '@/hooks/useManagementSearchShortcut'

type Organization = { id: string, name: string, slug: string, status: string, member_count: number, created_at: string, last_active_at: string | null }
type SortKey = 'created' | 'lastActive' | 'members' | 'name' | 'slug' | 'status'

const createdDateFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC' })
const lastActiveDateFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', dateStyle: 'medium', timeStyle: 'short' })

export default function OrganizationList({ organizations, asOf }: { organizations: Organization[], asOf: number }) {
    const { organizationId, organizations: accessibleOrganizations, canSwitchOrganization } = useWorkspace()
    const [selection, setSelection] = useState<{ days: number, segment?: Segment, now: number }>({ days: 30, now: asOf })
    const current = cohort(organizations, selection.now, selection.days)
    const previous = cohort(organizations, selection.now, selection.days, 1)
    const [search, setSearch] = useState('')
    const [searchOpen, setSearchOpen] = useState(false)
    const [sort, setSort] = useState<{ key: SortKey, direction: 'asc' | 'desc' }>({ key: 'name', direction: 'asc' })
    const searchInput = useRef<HTMLInputElement>(null)
    const searchButton = useRef<HTMLButtonElement>(null)

    function openSearch() {
        setSearchOpen(true)
        requestAnimationFrame(() => searchInput.current?.focus())
    }

    function closeSearch() {
        setSearch('')
        setSearchOpen(false)
        requestAnimationFrame(() => searchButton.current?.focus())
    }

    useManagementSearchShortcut(() => {
        if (searchOpen) {
            searchInput.current?.focus()
            searchInput.current?.select()
        } else openSearch()
    })

    const query = search.trim().toLowerCase()
    const accessibleOrganizationIds = new Set(accessibleOrganizations.filter(org => org.lifecycleStatus === 'active').map(org => org.id))
    const rows = filterRowsByQueryAndStatus(
        selection.segment ? current[selection.segment] : organizations,
        'all',
        query,
        org => org.status,
        org => `${org.name} ${org.slug} ${org.status}`.toLowerCase(),
    )
    const sortedRows = [...rows].sort((a, b) => {
        const sign = sort.direction === 'asc' ? 1 : -1
        const comparison = sort.key === 'created'
            ? Date.parse(a.created_at) - Date.parse(b.created_at)
            : sort.key === 'lastActive'
                ? (a.last_active_at ? Date.parse(a.last_active_at) : -Infinity) - (b.last_active_at ? Date.parse(b.last_active_at) : -Infinity)
                : sort.key === 'members'
                    ? a.member_count - b.member_count
                    : a[sort.key].localeCompare(b[sort.key], undefined, { sensitivity: 'base', numeric: true })
        return sign * comparison || a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }) || a.id.localeCompare(b.id)
    })

    function toggleSort(key: SortKey) {
        setSort(current => ({ key, direction: current.key === key && current.direction === 'asc' ? 'desc' : 'asc' }))
    }

    function sortHeading(label: string, key: SortKey) {
        const active = sort.key === key
        return <th key={key} scope='col' aria-sort={active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'none'} className='whitespace-nowrap px-3 py-3 font-medium'>
            <button type='button' onClick={() => toggleSort(key)} aria-label={`Sort by ${label}, ${active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : 'currently inactive'}`} aria-pressed={active} className='inline-flex items-center gap-1.5 hover:text-ui-text focus-visible:outline-2 focus-visible:outline-ui-primary'>
                {label}<SortIndicator active={active} direction={sort.direction} />
            </button>
        </th>
    }

    return <div className='p-4'>
        <AdoptionPanel current={current} previous={previous} selection={selection} onChange={setSelection} />
        <div className='mb-4 flex flex-wrap items-center justify-between gap-3'>
            <p role='status' className='text-sm text-ui-muted'>{rows.length} of {organizations.length} organizations</p>
            {searchOpen ? <div className='flex items-center gap-2 rounded-lg border border-ui-border bg-ui-panel px-3 focus-within:ring-2 focus-within:ring-ui-primary'>
                <Search size={16} className='shrink-0 text-ui-muted' aria-hidden='true' />
                <input ref={searchInput} type='search' aria-label='Search organizations' aria-keyshortcuts='Meta+J Control+J' placeholder='Search' value={search} onChange={event => setSearch(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); closeSearch() } }} className='h-9 w-48 bg-transparent text-sm text-ui-text outline-none placeholder:text-ui-muted' />
                <button type='button' aria-label='Close organization search' title='Close search' onClick={closeSearch} className='grid size-6 place-items-center rounded text-ui-muted hover:bg-ui-panel hover:text-ui-text'><X size={15} aria-hidden='true' /></button>
            </div> : <button ref={searchButton} type='button' aria-label='Search (Cmd J)' aria-keyshortcuts='Meta+J Control+J' title='Search organizations (Cmd J)' onClick={openSearch} className='inline-flex h-9 items-center gap-2 rounded-lg border border-ui-border bg-ui-panel px-3 text-sm font-semibold text-ui-muted hover:bg-ui-raised hover:text-ui-text'>
                <Search size={16} aria-hidden='true' /><span>Search</span><kbd className='rounded border border-ui-border px-1.5 py-0.5 text-[10px] font-semibold'>⌘ J</kbd>
            </button>}
        </div>
        <div className='overflow-x-auto'>
            <DashboardTable
                className='w-full text-left text-sm'
                headClassName='border-b border-ui-border text-ui-muted'
                bodyClassName={null}
                columnHeaders={[
                    sortHeading('Organization', 'name'), sortHeading('Slug', 'slug'), sortHeading('Status', 'status'), sortHeading('Members', 'members'),
                    sortHeading('Created', 'created'), sortHeading('Last active (UTC)', 'lastActive'), <th key='switch' scope='col' className='w-12 px-3 py-3'><span className='sr-only'>Open organization</span></th>,
                ]}
            >{sortedRows.map(org => <tr key={org.id} className='border-b border-ui-border text-ui-text'>
                    <td className='px-3 py-3 font-medium'>{org.name}</td>
                    <td className='px-3 py-3 text-ui-muted'>{org.slug}</td>
                    <td className='px-3 py-3 capitalize'>{org.status}</td>
                    <td className='px-3 py-3'>{org.member_count}</td>
                    <td className='whitespace-nowrap px-3 py-3'>{createdDateFormatter.format(new Date(org.created_at))}</td>
                    <td className='whitespace-nowrap px-3 py-3'>{org.last_active_at ? <time dateTime={org.last_active_at}>{lastActiveDateFormatter.format(new Date(org.last_active_at))}</time> : 'No recorded activity'}</td>
                    <td className='px-3 py-2 text-right'>{org.id === organizationId ? <span aria-current='true' className='whitespace-nowrap rounded-md border border-ui-border px-2 py-1 text-xs font-medium text-ui-muted'>Current</span> : canSwitchOrganization && org.status === 'active' && accessibleOrganizationIds.has(org.id) ? <Link href={`/organizations?org=${encodeURIComponent(org.id)}`} aria-label={`Switch to ${org.name}`} title={`Switch to ${org.name}`} className='ml-auto grid h-8 w-8 place-items-center rounded-lg text-ui-muted transition hover:bg-ui-raised hover:text-ui-text'>
                        <ArrowLeftRight className='h-4 w-4' />
                    </Link> : null}</td>
                </tr>)}</DashboardTable>
            {!sortedRows.length && <p className='py-8 text-center text-ui-muted'>{organizations.length ? 'No organizations match your search.' : 'No organizations found.'}</p>}
        </div>
    </div>
}
