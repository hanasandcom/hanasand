'use client'

import { Archive, Music2, RefreshCw } from 'lucide-react'
import DraftCategoryManager from './draft-category-manager'
import TrackRow, { type Track } from './track-row'

type Section = 'drafts' | 'music' | 'effects' | 'archived'
type Props = {
    section: Section
    items: Track[]
    categories: string[]
    customCategories: string[]
    query: string
    categoryFilter: string
    loadError: string
    authRequired: boolean
    onQueryChange: (value: string) => void
    onCategoryFilterChange: (value: string) => void
    onRefresh: () => void
    onCreateCategory: (label: string) => Promise<boolean>
    onDeleteCategory: (label: string) => void
    onArchive: (track: Track) => void
    onRestore: (track: Track) => void
    onMove: (track: Track, destination: 'music' | 'effects') => void
    onRemix: (track: Track) => void
    onSaveEdit: (
        track: Track,
        title: string,
        prompt: string,
        categories: string[],
    ) => Promise<boolean>
}

export default function DraftLibraryPanel(props: Props) {
    const draftPanel = props.section === 'drafts'
    const title =
        props.section === 'archived'
            ? 'Archive'
            : props.section === 'effects'
                ? 'Sound effects'
                : props.section === 'music'
                    ? 'Music'
                    : 'Drafts'


    return (
        <section
            aria-labelledby='library-heading'
            className='flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ui-border bg-ui-panel shadow-lg shadow-black/10'
        >
            <header className='flex shrink-0 items-center justify-between gap-3 border-b border-ui-border px-4 py-3'>
                <div className='flex items-center gap-2'>
                    <h2 id='library-heading' className='text-sm font-semibold'>
                        {title}
                    </h2>
                    <span className='rounded-full bg-ui-raised px-2 py-0.5 text-[10px] text-ui-muted'>
                        {props.items.length}
                    </span>
                </div>
                <button
                    type='button'
                    onClick={props.onRefresh}
                    aria-label='Refresh music library'
                    title='Refresh'
                    className='grid h-8 w-8 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised hover:text-ui-text'
                >
                    <RefreshCw className='h-4 w-4' />
                </button>
            </header>
            {draftPanel ? (
                <DraftCategoryManager
                    query={props.query}
                    categoryFilter={props.categoryFilter}
                    categories={props.categories}
                    customCategories={props.customCategories}
                    onQueryChange={props.onQueryChange}
                    onCategoryFilterChange={props.onCategoryFilterChange}
                    onCreateCategory={props.onCreateCategory}
                    onDeleteCategory={props.onDeleteCategory}
                />
            ) : null}
            <div className='min-h-0 flex-1 overflow-y-auto'>
                {props.loadError && !props.authRequired ? (
                    <div className='m-3 rounded-xl border border-ui-border px-4 py-4 text-sm text-ui-muted'>
                        {props.loadError}
                    </div>
                ) : props.items.length ? (
                    <div className='divide-y divide-ui-border'>
                        {props.items.map(track => (
                            <TrackRow
                                key={`${track.bucket}:${track.id}`}
                                track={track}
                                archived={props.section === 'archived'}
                                categories={props.categories}
                                onArchive={() => props.onArchive(track)}
                                onRestore={() => props.onRestore(track)}
                                onMove={destination => props.onMove(track, destination)}
                                onRemix={() => props.onRemix(track)}
                                onSaveEdit={(title, prompt, categories) =>
                                    props.onSaveEdit(track, title, prompt, categories)
                                }
                            />
                        ))}
                    </div>
                ) : (
                    <div className='px-5 py-12 text-center'>
                        <div className='mx-auto grid h-11 w-11 place-items-center rounded-full bg-ui-raised'>
                            <Music2 className='h-5 w-5 text-ui-muted/70' />
                        </div>
                        <p className='mt-3 text-sm font-medium'>
                            {props.query || props.categoryFilter
                                ? 'No matching drafts'
                                : draftPanel
                                    ? 'Your next sound starts here'
                                    : 'Nothing here yet'}
                        </p>
                        <p className='mt-1 text-xs text-ui-muted'>
                            {props.section === 'archived'
                                ? 'Archived tracks are available here for 48 hours.'
                                : 'Create a track, then keep it as a draft or move it into your library.'}
                        </p>
                        {props.section === 'archived' ? (
                            <Archive className='mx-auto mt-3 h-4 w-4 text-ui-muted' />
                        ) : null}
                    </div>
                )}
            </div>
        </section>
    )
}
