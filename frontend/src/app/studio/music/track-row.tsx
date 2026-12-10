'use client'

import { useRef, useState } from 'react'
import { Pause, Play, X } from 'lucide-react'
import TrackRowActions from './track-row-actions'
import TrackRowEditor from './track-row-editor'

export type Track = {
    id: string
    title: string
    prompt: string
    lyrics: string
    categories?: string[]
    duration_seconds?: number | null
    archived_at?: string | null
    created_at: string
    bucket: 'drafts' | 'music' | 'effects'
    parameters?: Record<string, unknown>
}

type TrackRowProps = {
    track: Track
    archived: boolean
    categories: string[]
    onArchive: () => void
    onRestore: () => void
    onMove: (destination: 'music' | 'effects') => void
    onRemix: () => void
    onSaveEdit: (title: string, prompt: string, categories: string[]) => Promise<boolean>
}

export default function TrackRow({
    track,
    archived,
    categories,
    onArchive,
    onRestore,
    onMove,
    onRemix,
    onSaveEdit,
}: TrackRowProps) {
    const audio = useRef<HTMLAudioElement>(null)
    const [playing, setPlaying] = useState(false)
    const [current, setCurrent] = useState(0)
    const [duration, setDuration] = useState(track.duration_seconds || 0)
    const [promptOpen, setPromptOpen] = useState(false)
    const [editing, setEditing] = useState(false)
    const toggle = () => {
        const element = audio.current
        if (!element) return
        if (element.paused) void element.play()
        else element.pause()
    }
    return (
        <article className='grid gap-3 px-4 py-4 transition hover:bg-ui-canvas/55 sm:grid-cols-[40px_minmax(0,1fr)_auto] sm:items-center'>
            <audio
                ref={audio}
                src={`/api/studio/music/audio/${track.bucket}/${track.id}`}
                preload='metadata'
                onPlay={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
                onLoadedMetadata={event => setDuration(event.currentTarget.duration || duration)}
                onDurationChange={event => setDuration(event.currentTarget.duration || duration)}
                onTimeUpdate={event => setCurrent(event.currentTarget.currentTime)}
            />
            <button
                type='button'
                onClick={toggle}
                className={[
                    'grid h-10 w-10 place-items-center rounded-full bg-ui-raised',
                    'text-ui-text transition hover:bg-ui-primary hover:text-ui-on-primary',
                ].join(' ')}
                aria-label={`${playing ? 'Pause' : 'Play'} ${track.title}`}
            >
                {playing ? (
                    <Pause className='h-4 w-4 fill-current' />
                ) : (
                    <Play className='ml-0.5 h-4 w-4 fill-current' />
                )}
            </button>
            <div className='min-w-0'>
                {editing ? (
                    <TrackRowEditor
                        track={track}
                        categories={categories}
                        onCancel={() => setEditing(false)}
                        onSave={onSaveEdit}
                    />
                ) : (
                    <>
                        <div className='flex items-baseline justify-between gap-3'>
                            <h3 className='truncate text-sm font-medium'>{track.title}</h3>
                            <time className='shrink-0 text-[11px] text-ui-muted'>
                                {formatTime(current)} / {formatTime(duration)}
                            </time>
                        </div>
                        {track.categories?.length ? (
                            <div className='mt-1 flex flex-wrap gap-1'>
                                {track.categories.map(category => (
                                    <span
                                        key={category}
                                        className='rounded-full bg-ui-raised px-2 py-0.5 text-[10px] text-ui-muted'
                                    >
                                        {category}
                                    </span>
                                ))}
                            </div>
                        ) : null}
                        {promptOpen ? (
                            <p className='mt-1 whitespace-pre-wrap text-xs leading-5 text-ui-muted'>
                                {track.prompt || 'No prompt saved'}
                            </p>
                        ) : null}
                        <input
                            aria-label={`Seek ${track.title}`}
                            type='range'
                            min={0}
                            max={duration || 1}
                            step={0.1}
                            value={Math.min(current, duration || 0)}
                            onChange={event => {
                                if (audio.current)
                                    audio.current.currentTime = Number(event.target.value)
                            }}
                            className={[
                                'music-seek mt-2 block h-1 w-full cursor-pointer appearance-none',
                                'rounded-full bg-ui-raised accent-ui-primary',
                            ].join(' ')}
                            style={{
                                background: `linear-gradient(
                                    to right,
                                    var(--ui-primary) ${duration ? (current / duration) * 100 : 0}%,
                                    var(--ui-raised) 0
                                )`,
                            }}
                        />
                    </>
                )}
            </div>
            {!editing ? (
                <TrackRowActions
                    track={track}
                    archived={archived}
                    onEdit={() => setEditing(true)}
                    onArchive={onArchive}
                    onRestore={onRestore}
                    onMove={onMove}
                    onRemix={onRemix}
                    onTogglePrompt={() => setPromptOpen(open => !open)}
                    promptOpen={promptOpen}
                />
            ) : (
                <button
                    type='button'
                    onClick={() => setEditing(false)}
                    aria-label='Close draft editor'
                    className='grid h-9 w-9 place-items-center rounded-lg text-ui-muted hover:bg-ui-raised'
                >
                    <X className='h-4 w-4' />
                </button>
            )}
        </article>
    )
}

function formatTime(value: number) {
    if (!Number.isFinite(value) || value <= 0) return '0:00'
    return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`
}
