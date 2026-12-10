'use client'

import { useState } from 'react'
import { List, Pencil, RotateCcw, Send, Trash2 } from 'lucide-react'
import type { Track } from './track-row'

type Props = {
    track: Track
    archived: boolean
    onEdit: () => void
    onArchive: () => void
    onRestore: () => void
    onMove: (destination: 'music' | 'effects') => void
    onRemix: () => void
    onTogglePrompt: () => void
    promptOpen: boolean
}

export default function TrackRowActions(props: Props) {
    return (
        <div className='flex items-center justify-end gap-1 text-ui-muted'>
            {props.track.bucket === 'drafts' && !props.archived ? (
                <button
                    type='button'
                    onClick={props.onEdit}
                    title='Edit draft title and generation prompt'
                    aria-label={`Edit ${props.track.title}`}
                    className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-ui-raised hover:text-ui-text'
                >
                    <Pencil className='h-4 w-4' />
                </button>
            ) : null}
            <button
                type='button'
                onClick={props.onTogglePrompt}
                aria-expanded={props.promptOpen}
                title={props.promptOpen ? 'Hide prompt' : 'Show prompt'}
                aria-label={`${props.promptOpen ? 'Hide' : 'Show'} prompt for ${props.track.title}`}
                className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-ui-raised hover:text-ui-text'
            >
                <List className='h-4 w-4' />
            </button>
            {!props.archived ? (
                <button
                    type='button'
                    onClick={props.onRemix}
                    title='Send to Remix'
                    aria-label={`Send ${props.track.title} to Remix`}
                    className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-ui-primary/10 hover:text-ui-primary'
                >
                    <RotateCcw className='h-4 w-4' />
                </button>
            ) : null}
            {!props.archived && props.track.bucket === 'drafts' ? (
                <MoveMenu onMove={props.onMove} />
            ) : null}
            {props.archived ? (
                <button
                    type='button'
                    onClick={props.onRestore}
                    title='Restore'
                    aria-label={`Restore ${props.track.title}`}
                    className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-emerald-500/10 hover:text-emerald-400'
                >
                    <RotateCcw className='h-4 w-4' />
                </button>
            ) : (
                <button
                    type='button'
                    onClick={props.onArchive}
                    title='Archive for 48 hours'
                    aria-label={`Archive ${props.track.title}`}
                    className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-red-500/10 hover:text-red-400'
                >
                    <Trash2 className='h-4 w-4' />
                </button>
            )}
        </div>
    )
}

function MoveMenu({ onMove }: { onMove: Props['onMove'] }) {
    const [open, setOpen] = useState(false)
    return (
        <div className='relative'>
            <button
                type='button'
                onClick={() => setOpen(value => !value)}
                aria-expanded={open}
                aria-label='Move draft'
                title='Move draft'
                className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-ui-raised hover:text-ui-text'
            >
                <Send className='h-4 w-4' />
            </button>
            {open ? (
                <div className='absolute right-0 top-10 z-10 grid min-w-40 rounded-xl border border-ui-border bg-ui-panel p-1 shadow-xl'>
                    <button
                        type='button'
                        onClick={() => onMove('music')}
                        className='rounded-lg px-3 py-2 text-left text-xs hover:bg-ui-raised'
                    >
                        Move to Music
                    </button>
                    <button
                        type='button'
                        onClick={() => onMove('effects')}
                        className='rounded-lg px-3 py-2 text-left text-xs hover:bg-ui-raised'
                    >
                        Move to Sound Effects
                    </button>
                </div>
            ) : null}
        </div>
    )
}

