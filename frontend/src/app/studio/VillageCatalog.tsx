'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { villageCatalog } from './villageAssets'

export default function VillageCatalog({ selectedSlug }: { selectedSlug?: string }) {
    const [query, setQuery] = useState('')
    const visible = useMemo(() => villageCatalog.filter(asset => `${asset.label} ${asset.kind} ${asset.biome.join(' ')} ${asset.description} ${asset.acquisition}`.toLowerCase().includes(query.trim().toLowerCase())), [query])
    const selected = villageCatalog.find(asset => asset.slug === selectedSlug) ?? visible[0] ?? villageCatalog[0]
    return <main className='mx-auto min-h-[70vh] max-w-6xl px-4 py-8 md:px-8'>
        <nav aria-label='Breadcrumb' className='mb-6 flex items-center gap-2 text-sm text-ui-secondary'><Link href='/studio' className='hover:text-ui-text'>Overview</Link><span aria-hidden='true'>/</span><Link href='/studio/villages/buildings' className='hover:text-ui-text'>Villages</Link><span aria-hidden='true'>/</span><span>Buildings</span>{selectedSlug && <><span aria-hidden='true'>/</span><span>{selected.label}</span></>}</nav>
        <h1 className='text-3xl font-semibold tracking-tight text-ui-text'>Village Buildings</h1>
        <p className='mt-2 max-w-3xl text-sm text-ui-secondary'>Friendly settlements adapt to their biome. Explore homes, workshops, harvest sites, paths, and village walls; some can be claimed and others are earned.</p>
        <section aria-label='Village assets' className='mt-6 grid gap-4 rounded-xl border border-ui-border bg-ui-panel p-4 md:grid-cols-[minmax(15rem,0.9fr)_minmax(0,1.6fr)]'>
            <nav aria-label='Village entries' className='max-h-[70vh] min-w-0 overflow-y-auto'>
                <div className='sticky top-0 z-10 mb-3 bg-ui-panel pb-2'><label className='flex items-center gap-2 rounded-lg border border-ui-border bg-ui-canvas px-3 py-2'><Search aria-hidden='true' className='h-4 w-4 shrink-0 text-ui-secondary' /><input type='search' value={query} onChange={event => setQuery(event.target.value)} placeholder='Search buildings, biomes…' aria-label='Search village assets' className='min-w-0 flex-1 bg-transparent text-sm text-ui-text outline-none placeholder:text-ui-secondary' /></label><p className='px-2 pt-2 text-xs text-ui-secondary'>{visible.length} assets · {visible.filter(item => item.kind === 'building').length} buildings · {visible.filter(item => item.kind === 'resource').length} resources · {visible.filter(item => item.kind === 'structure').length} structures</p></div>
                <ul className='grid gap-2'>{visible.map(item => <li key={item.slug}><Link href={`/studio/villages/buildings/${item.slug}`} aria-current={item.slug === selected.slug ? 'page' : undefined} className={`flex min-w-0 items-center justify-between gap-3 rounded-lg border px-3 py-2 ${item.slug === selected.slug ? 'border-ui-primary bg-ui-primary/10' : 'border-ui-border hover:bg-ui-canvas'}`}><span className='min-w-0'><span className='block truncate text-sm font-medium text-ui-text'>{item.label}</span><span className='block truncate text-xs text-ui-secondary'>{item.biome[0]} · {item.acquisition}</span></span><Image src={item.preview} alt='' aria-hidden='true' width={56} height={56} unoptimized loading='lazy' className='h-14 w-14 shrink-0 object-contain' /></Link></li>)}</ul>
                {visible.length === 0 && <p className='px-2 py-4 text-sm text-ui-secondary'>No village assets match that search.</p>}
            </nav>
            <article className='min-w-0 overflow-hidden rounded-lg border border-ui-border bg-ui-canvas'>
                <div className='grid min-h-72 place-items-center bg-gradient-to-b from-[#263229] to-[#121713] p-6'><Image src={selected.preview} alt={`${selected.label} — ${selected.biome[0]} village artwork`} width={720} height={560} priority unoptimized className='max-h-[55vh] w-full max-w-2xl object-contain drop-shadow-2xl' /></div>
                <div className='grid gap-3 p-5'><div className='flex flex-wrap items-center justify-between gap-2'><h2 className='text-2xl font-semibold text-ui-text'>{selected.label}</h2><span className='rounded-full border border-ui-border px-3 py-1 text-xs font-semibold text-ui-primary'>{selected.acquisition}</span></div><p className='text-sm text-ui-secondary'>{selected.description}</p><dl className='grid gap-3 border-t border-ui-border pt-4 sm:grid-cols-2'><div><dt className='text-xs uppercase tracking-wide text-ui-secondary'>Type</dt><dd className='mt-1 text-sm text-ui-text'>{selected.kind}</dd></div><div><dt className='text-xs uppercase tracking-wide text-ui-secondary'>Footprint</dt><dd className='mt-1 text-sm capitalize text-ui-text'>{selected.footprint}</dd></div><div><dt className='text-xs uppercase tracking-wide text-ui-secondary'>Biomes</dt><dd className='mt-1 text-sm text-ui-text'>{selected.biome.join(' · ')}</dd></div><div><dt className='text-xs uppercase tracking-wide text-ui-secondary'>Village features</dt><dd className='mt-1 text-sm text-ui-text'>{[selected.wall && 'Protective wall', selected.farm && 'Farm or harvest plot'].filter(Boolean).join(' · ') || 'Open settlement building'}</dd></div></dl></div>
            </article>
        </section>
    </main>
}
