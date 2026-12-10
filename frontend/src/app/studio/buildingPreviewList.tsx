'use client'

import NextImage from 'next/image'
import { Search, X } from 'lucide-react'
import BuildingSortMenu from './buildingSortMenu'
import type { BuildingSort } from './buildingSort'
import { buildingThumbnail } from './buildingPreviewModels'
import type { Catalog, Entry } from './buildingPreviewModels'

type Group = { label: string; entries: Entry[] }
type Props = {
    catalog: Catalog;
    title: string;
    singular: string;
    searchOpen: boolean;
    search: string;
    searchInput: React.RefObject<HTMLInputElement | null>;
    sort: BuildingSort;
    groups: Group[];
    selected: string;
    catalogReady: boolean;
    visibleCount: number;
    onSearchToggle: () => void;
    onSearchChange: (value: string) => void;
    onSearchClose: () => void;
    onSortChange: (value: BuildingSort) => void;
    onSelect: (entry: Entry) => void;
}

export default function BuildingPreviewList(props: Props) {
    const query = props.search.trim().toLowerCase()
    const thumbnailOrder = new Map(
        props.groups.flatMap((group) => group.entries).map((
            entry,
            index,
        ) => [entry.id, index]),
    )

    return (
        <aside>
            <header className='mb-3 flex items-center justify-between gap-2'>
                <h2 className='text-xl font-semibold'>{props.title}</h2>
                <div className='flex items-center gap-1'>
                    <button
                        type='button'
                        onClick={props.onSearchToggle}
                        aria-label={props.searchOpen ? `Close ${props.singular} search` : `Search ${props.title.toLowerCase()}`}
                        aria-expanded={props.searchOpen}
                        aria-controls={`${props.singular}-search`}
                        className='rounded-md p-2 text-ui-secondary hover:bg-ui-canvas hover:text-ui-primary'
                    >
                        {props.searchOpen
                            ? <X aria-hidden='true' className='h-4 w-4' />
                            : <Search aria-hidden='true' className='h-4 w-4' />}
                    </button>
                    {props.catalog === 'buildings'
                        ? (
                            <BuildingSortMenu
                                value={props.sort}
                                onChange={props.onSortChange}
                            />
                        )
                        : null}
                </div>
            </header>
            {props.searchOpen
                ? (
                    <input
                        ref={props.searchInput}
                        id={`${props.singular}-search`}
                        type='search'
                        value={props.search}
                        onChange={(event) => props.onSearchChange(event.target.value)}
                        onKeyDown={(event) => {
                            if (event.key === 'Escape') props.onSearchClose()
                        }}
                        placeholder={`Search ${props.title.toLowerCase()}`}
                        aria-label={`Search ${props.title.toLowerCase()}`}
                        className={[
                            'mb-3 w-full rounded-md border border-ui-border bg-ui-canvas px-3 py-2 text-sm',
                            'text-ui-primary outline-none focus:border-ui-primary',
                        ].join(' ')}
                    />
                )
                : null}
            <div
                tabIndex={0}
                aria-label={`${props.title} list`}
                className={[
                    'grid max-h-48 content-start gap-2 overflow-y-auto [scrollbar-width:none]',
                    '[&::-webkit-scrollbar]:hidden md:max-h-128',
                ].join(' ')}
            >
                {props.groups.map((group) => (
                    <div key={group.label || 'all'} className='grid content-start gap-2'>
                        {group.label
                            ? (
                                <p className='px-1 pt-2 text-xs font-semibold text-ui-secondary'>
                                    {group.label}
                                </p>
                            )
                            : null}
                        {group.entries.map((entry, index) => (
                            <BuildingPreviewListItem
                                key={entry.id}
                                entry={entry}
                                catalog={props.catalog}
                                selected={props.selected === entry.id}
                                catalogReady={props.catalogReady}
                                order={thumbnailOrder.get(entry.id) ?? index}
                                onSelect={() => props.onSelect(entry)}
                            />
                        ))}
                    </div>
                ))}
            </div>
            {query && props.visibleCount === 0
                ? (
                    <p className='py-3 text-sm text-ui-secondary'>
                        No {props.title.toLowerCase()} found.
                    </p>
                )
                : null}
        </aside>
    )
}

function BuildingPreviewListItem({
    entry,
    catalog,
    selected,
    catalogReady,
    order,
    onSelect,
}: {
    entry: Entry;
    catalog: Catalog;
    selected: boolean;
    catalogReady: boolean;
    order: number;
    onSelect: () => void;
}) {
    const thumbnail = getThumbnail(entry, catalog, catalogReady)
    return (
        <button
            type='button'
            onClick={onSelect}
            aria-pressed={selected}
            className={`rounded-lg border px-2.5 py-1.5 text-left ${
                selected ? 'border-ui-primary bg-ui-primary/10' : 'border-ui-border hover:bg-ui-canvas'
            }`}
        >
            <span className='flex items-center justify-between gap-2'>
                <span>
                    <span className='block font-medium'>{entry.name}</span>
                    {catalog === 'characters' && entry.mesh && entry.triangles > 0
                        ? (
                            <span className='text-xs text-slate-500 dark:text-slate-400'>
                                {entry.triangles.toLocaleString()} triangles
                            </span>
                        )
                        : null}
                </span>
                {thumbnail
                    ? (
                        <NextImage
                            src={thumbnail}
                            alt=''
                            aria-hidden='true'
                            width={48}
                            height={48}
                            unoptimized
                            loading={order < 4 ? 'eager' : 'lazy'}
                            fetchPriority={order < 2 ? 'high' : order < 4 ? 'auto' : 'low'}
                            className='h-12 w-12 shrink-0 rounded-md border border-ui-border/50 bg-ui-canvas p-0.5 object-contain'
                        />
                    )
                    : null}
            </span>
        </button>
    )
}

function getThumbnail(entry: Entry, catalog: Catalog, catalogReady: boolean) {
    if (catalog === 'buildings' && catalogReady) return buildingThumbnail(entry)
    if (catalog === 'characters') {
        return entry.thumbnail ?? `/characters/thumbnails/${entry.id}.webp`
    }
    if (catalog === 'structures') return entry.thumbnail ?? entry.artwork
    return undefined
}
