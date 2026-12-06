'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useRef, useState } from 'react'
import { ListFilter, Search, X } from 'lucide-react'
import type { DecorationCatalogItem } from './decorationCatalog'

type DecorationFilter = 'all' | 'upgradeable' | 'static'

export default function DecorationList({ entries, selectedSlug }: { entries: DecorationCatalogItem[]; selectedSlug?: string }) {
    const [searchOpen, setSearchOpen] = useState(false)
    const [query, setQuery] = useState('')
    const [filter, setFilter] = useState<DecorationFilter>('all')
    const [filterOpen, setFilterOpen] = useState(false)
    const input = useRef<HTMLInputElement>(null)
    const visible = useMemo(() => entries.filter(entry => {
        const matchesSearch = `${entry.label} ${entry.description ?? ''}`.toLowerCase().includes(query.trim().toLowerCase())
        const upgradeable = entry.slug === 'hero-statue' || entry.slug === 'stone-statue'
        return matchesSearch && (filter === 'all' || (filter === 'upgradeable' ? upgradeable : !upgradeable))
    }), [entries, filter, query])

    return <nav aria-label='Decoration entries' className='max-h-[65vh] min-w-0 overflow-y-auto'>
        <div className='mb-3 flex items-center justify-between gap-2'>
            <h2 className='px-2 text-sm font-semibold text-ui-secondary'>{visible.length} {visible.length === 1 ? 'entry' : 'entries'}</h2>
            <div className='flex items-center gap-1'>
                <button type='button' onClick={() => { setSearchOpen(value => !value); setQuery(''); if (!searchOpen) requestAnimationFrame(() => input.current?.focus()) }} aria-label={searchOpen ? 'Close decoration search' : 'Search decorations'} aria-expanded={searchOpen} aria-controls='decoration-search' className='rounded-md p-2 text-ui-secondary hover:bg-ui-canvas hover:text-ui-primary'>
                    {searchOpen ? <X aria-hidden='true' className='h-4 w-4' /> : <Search aria-hidden='true' className='h-4 w-4' />}
                </button>
                <div className='relative'>
                    <button type='button' onClick={() => setFilterOpen(value => !value)} aria-label='Filter decorations' aria-expanded={filterOpen} className='rounded-md p-2 text-ui-secondary hover:bg-ui-canvas hover:text-ui-primary'><ListFilter aria-hidden='true' className='h-4 w-4' /></button>
                    {filterOpen && <div role='group' aria-label='Filter decorations' className='absolute right-0 top-full z-30 mt-1 min-w-44 rounded-lg border border-ui-border bg-ui-panel p-1 shadow-lg'>
                        {([{ value: 'all', label: 'All decorations' }, { value: 'upgradeable', label: 'Upgradeable statues' }, { value: 'static', label: 'Static decorations' }] as const).map(option => <button key={option.value} type='button' aria-pressed={filter === option.value} onClick={() => { setFilter(option.value); setFilterOpen(false) }} className={`block w-full rounded-md px-3 py-2 text-left text-sm ${filter === option.value ? 'bg-ui-primary/10 font-semibold text-ui-primary' : 'text-ui-secondary hover:bg-ui-canvas hover:text-ui-primary'}`}>{option.label}</button>)}
                    </div>}
                </div>
            </div>
        </div>
        {searchOpen && <input ref={input} id='decoration-search' type='search' value={query} onChange={event => setQuery(event.target.value)} onKeyDown={event => { if (event.key === 'Escape') { setSearchOpen(false); setQuery('') } }} placeholder='Search decorations' aria-label='Search decorations' className='mb-3 w-full rounded-md border border-ui-border bg-ui-canvas px-3 py-2 text-sm text-ui-primary outline-none focus:border-ui-primary' />}
        <ul className='grid gap-2'>
            {visible.map((entry, index) => <li key={entry.slug}><Link href={`/studio/base/decorations/${entry.slug}`} aria-current={selectedSlug === entry.slug ? 'page' : undefined} className={`flex min-w-0 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm ${selectedSlug === entry.slug ? 'border-ui-primary bg-ui-primary/10 font-semibold text-ui-primary' : 'border-ui-border text-ui-text hover:bg-ui-canvas'}`}>
                <span className='min-w-0 truncate'>{entry.label}</span>
                <Image src={`/buildings/thumbnails/decorations/${entry.slug}.webp`} alt='' aria-hidden='true' width={48} height={48} unoptimized loading={index < 2 ? 'eager' : 'lazy'} fetchPriority={index < 2 ? 'high' : 'low'} className='h-12 w-12 shrink-0 object-contain' />
            </Link></li>)}
        </ul>
        {visible.length === 0 && <p className='px-2 py-3 text-sm text-ui-secondary'>No decorations found.</p>}
    </nav>
}
