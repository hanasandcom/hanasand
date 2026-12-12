'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { SettlementDetail, StatusMark } from './SettlementDetail'
import type { StudioSettlementAsset } from './studioNavigationData'

export default function SettlementCatalog({
    entries,
    selectedSlug,
}: {
    entries: StudioSettlementAsset[];
    selectedSlug?: string;
}) {
    const [query, setQuery] = useState('')
    const visible = useMemo(
        () =>
            entries.filter((item) =>
                `${item.label} ${item.biome} ${item.size} ${item.buildingCount} ${item.acquisition}`
                    .toLowerCase()
                    .includes(query.trim().toLowerCase()),
            ),
        [entries, query],
    )
    const selected =
        entries.find((item) => item.slug === selectedSlug) ??
        visible[0] ??
        entries[0]
    if (!selected) {
        return (
            <main className='mx-auto min-h-[70vh] max-w-6xl px-4 py-8 md:px-8'>
                <h1 className='text-3xl font-semibold text-ui-text'>Settlements</h1>
                <p className='mt-4 text-sm text-ui-secondary'>
                    No settlement catalog is available.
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
                <span>Villages</span>
                {selectedSlug && (
                    <>
                        <span aria-hidden='true'>/</span>
                        <span>{selected.label}</span>
                    </>
                )}
            </nav>
            <h1 className='text-3xl font-semibold tracking-tight text-ui-text'>
                Villages, Towns &amp; Cities
            </h1>
            <p className='mt-2 max-w-3xl text-sm text-ui-secondary'>
                Settlements range from 5-building villages to 1,000-building cities. The
                status icon belongs to the whole settlement: fewer than 50 buildings are
                claimable; 50 or more are earned.
            </p>
            <section
                aria-label='Village and town settlements'
                className={[
                    'mt-6 grid min-w-0 gap-4 overflow-hidden rounded-xl border border-ui-border bg-ui-panel p-4',
                    'md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.6fr)]',
                ].join(' ')}
            >
                <nav
                    aria-label='Settlements'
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
                                placeholder='Search settlements or biomes…'
                                aria-label='Search settlements'
                                className='min-w-0 flex-1 bg-transparent text-sm text-ui-text outline-none placeholder:text-ui-secondary'
                            />
                        </label>
                        <p className='px-2 pt-2 text-xs text-ui-secondary'>
                            {visible.length} settlements across{' '}
                            {new Set(visible.map((item) => item.biome)).size} biomes
                        </p>
                    </div>
                    <ul className='grid min-w-0 gap-2'>
                        {visible.map((item) => (
                            <li key={item.slug} className='min-w-0'>
                                <Link
                                    href={`/studio/towns/villages/${item.slug}`}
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
                                        <span className='flex min-w-0 items-center gap-2'>
                                            <span className='truncate text-sm font-medium text-ui-text'>
                                                {item.label}
                                            </span>
                                            <StatusMark status={item.acquisition} />
                                        </span>
                                        <span className='block truncate text-xs text-ui-secondary'>
                                            {item.biome} · {item.buildingCount} buildings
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
                            No settlements match that search.
                        </p>
                    )}
                </nav>
                <SettlementDetail selected={selected} />
            </section>
        </main>
    )
}
