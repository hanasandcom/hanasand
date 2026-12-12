'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { VillageAssetDetail } from './VillageAssetDetail'
import type { StudioVillageAsset } from './studioNavigationData'

export default function VillageCatalog({
    entries,
    selectedSlug,
}: {
    entries: StudioVillageAsset[];
    selectedSlug?: string;
}) {
    const [query, setQuery] = useState('')
    const visible = useMemo(
        () =>
            entries.filter((asset) =>
                `${asset.label} ${asset.kind} ${asset.biome.join(' ')} ${asset.description}`
                    .toLowerCase()
                    .includes(query.trim().toLowerCase()),
            ),
        [entries, query],
    )
    const selected =
        entries.find((asset) => asset.slug === selectedSlug) ??
        visible[0] ??
        entries[0]
    if (!selected) {
        return (
            <main className='mx-auto min-h-[70vh] max-w-6xl px-4 py-8 md:px-8'>
                <h1 className='text-3xl font-semibold text-ui-text'>
                    Village buildings
                </h1>
                <p className='mt-4 text-sm text-ui-secondary'>
                    No village models are available.
                </p>
            </main>
        )
    }

    return (
        <main className='mx-auto min-h-[70vh] max-w-6xl px-4 py-8 md:px-8'>
            <nav
                aria-label='Breadcrumb'
                className='mb-6 flex items-center gap-2 text-sm text-ui-secondary'
            >
                <Link href='/studio' className='hover:text-ui-text'>
                    Overview
                </Link>
                <span aria-hidden='true'>/</span>
                <Link href='/studio/towns/villages' className='hover:text-ui-text'>
                    Towns
                </Link>
                <span aria-hidden='true'>/</span>
                <span>Buildings</span>
                {selectedSlug && (
                    <>
                        <span aria-hidden='true'>/</span>
                        <span>{selected.label}</span>
                    </>
                )}
            </nav>
            <h1 className='text-3xl font-semibold tracking-tight text-ui-text'>
                Village Buildings
            </h1>
            <p className='mt-2 max-w-3xl text-sm text-ui-secondary'>
                Every biome has its own resource economy and architectural forms, from
                deep-ocean pearl vaults to alpine emerald quarries.
            </p>
            <section
                aria-label='Village assets'
                className='mt-6 grid gap-4 rounded-xl border border-ui-border bg-ui-panel p-4 md:grid-cols-[minmax(15rem,0.9fr)_minmax(0,1.6fr)]'
            >
                <nav
                    aria-label='Village entries'
                    className='max-h-[70vh] min-w-0 overflow-y-auto'
                >
                    <div className='sticky top-0 z-10 mb-3 bg-ui-panel pb-2'>
                        <label className='flex items-center gap-2 rounded-lg border border-ui-border bg-ui-canvas px-3 py-2'>
                            <Search
                                aria-hidden='true'
                                className='h-4 w-4 shrink-0 text-ui-secondary'
                            />
                            <input
                                type='search'
                                value={query}
                                onChange={(event) => setQuery(event.target.value)}
                                placeholder='Search buildings, biomes…'
                                aria-label='Search village assets'
                                className='min-w-0 flex-1 bg-transparent text-sm text-ui-text outline-none placeholder:text-ui-secondary'
                            />
                        </label>
                        <p className='px-2 pt-2 text-xs text-ui-secondary'>
                            {visible.length} assets ·{' '}
                            {visible.filter((item) => item.kind === 'building').length}{' '}
                            buildings ·{' '}
                            {visible.filter((item) => item.kind === 'resource').length}{' '}
                            resources ·{' '}
                            {visible.filter((item) => item.kind === 'structure').length}{' '}
                            structures
                        </p>
                    </div>
                    <ul className='grid min-w-0 gap-2'>
                        {visible.map((item) => (
                            <li key={item.slug} className='min-w-0'>
                                <Link
                                    href={`/studio/villages/buildings/${item.slug}`}
                                    aria-current={
                                        item.slug === selected.slug ? 'page' : undefined
                                    }
                                    className={[
                                        'grid min-w-0 max-w-full items-center gap-3 overflow-hidden rounded-lg border px-3 py-2',
                                        'grid-cols-[minmax(0,1fr)_3.5rem]',
                                        item.slug === selected.slug
                                            ? 'border-ui-primary bg-ui-primary/10'
                                            : 'border-ui-border hover:bg-ui-canvas',
                                    ].join(' ')}
                                >
                                    <span className='min-w-0'>
                                        <span className='block truncate text-sm font-medium text-ui-text'>
                                            {item.label}
                                        </span>
                                        <span className='block truncate text-xs text-ui-secondary'>
                                            {item.biome[0]}
                                        </span>
                                    </span>
                                    <Image
                                        src={item.preview}
                                        alt=''
                                        aria-hidden='true'
                                        width={56}
                                        height={56}
                                        unoptimized
                                        loading='lazy'
                                        className='h-14 w-14 min-w-0 object-contain'
                                    />
                                </Link>
                            </li>
                        ))}
                    </ul>
                    {visible.length === 0 && (
                        <p className='px-2 py-4 text-sm text-ui-secondary'>
                            No village assets match that search.
                        </p>
                    )}
                </nav>
                <VillageAssetDetail selected={selected} />
            </section>
        </main>
    )
}
