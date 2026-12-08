'use client'

import { useRef, useState } from 'react'
import { List, Pause, Play, RotateCcw, Send, Trash2 } from 'lucide-react'

export type Track = { id: string, title: string, prompt: string, lyrics: string, duration_seconds?: number | null, archived_at?: string | null, created_at: string, bucket: 'drafts' | 'music' | 'effects', parameters?: Record<string, unknown> }

export default function TrackRow({ track, archived, onArchive, onRestore, onMove, onRemix }: { track: Track, archived: boolean, onArchive: () => void, onRestore: () => void, onMove: (destination: 'music' | 'effects') => void, onRemix: () => void }) {
    const audio = useRef<HTMLAudioElement>(null)
    const [playing, setPlaying] = useState(false)
    const [current, setCurrent] = useState(0)
    const [duration, setDuration] = useState(track.duration_seconds || 0)
    const [menuOpen, setMenuOpen] = useState(false)
    const [promptOpen, setPromptOpen] = useState(false)
    const toggle = () => { const element = audio.current; if (!element) return; if (element.paused) void element.play(); else element.pause() }
    return <article className='group grid gap-3 px-4 py-4 transition hover:bg-ui-canvas/55 sm:grid-cols-[40px_minmax(0,1fr)_auto] sm:items-center'>
        <audio ref={audio} src={`/api/studio/music/audio/${track.bucket}/${track.id}`} preload='metadata' onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onLoadedMetadata={event => setDuration(event.currentTarget.duration || duration)} onDurationChange={event => setDuration(event.currentTarget.duration || duration)} onTimeUpdate={event => setCurrent(event.currentTarget.currentTime)} />
        <button type='button' onClick={toggle} className='grid h-10 w-10 place-items-center rounded-full bg-ui-raised text-ui-text transition hover:bg-ui-primary hover:text-ui-on-primary' aria-label={`${playing ? 'Pause' : 'Play'} ${track.title}`}>{playing ? <Pause className='h-4 w-4 fill-current' /> : <Play className='ml-0.5 h-4 w-4 fill-current' />}</button>
        <div className='min-w-0'>
            <div className='flex items-baseline justify-between gap-3'><h3 className='truncate text-sm font-medium'>{track.title}</h3><time className='shrink-0 text-[11px] text-ui-muted'>{formatTime(current)} / {formatTime(duration)}</time></div>
            {promptOpen && <p className='mt-1 whitespace-pre-wrap text-xs leading-5 text-ui-muted'>{track.prompt || 'No prompt saved'}</p>}
            <input aria-label={`Seek ${track.title}`} type='range' min={0} max={duration || 1} step={0.1} value={Math.min(current, duration || 0)} onChange={event => { if (audio.current) audio.current.currentTime = Number(event.target.value) }} className='music-seek mt-2 block h-1 w-full cursor-pointer appearance-none rounded-full bg-ui-raised accent-ui-primary' style={{ background: `linear-gradient(to right, var(--ui-primary) ${duration ? current / duration * 100 : 0}%, var(--ui-raised) 0)` }} />
        </div>
        <div className='flex items-center justify-end gap-1 text-ui-muted'>
            <button type='button' onClick={() => setPromptOpen(open => !open)} aria-expanded={promptOpen} title={promptOpen ? 'Hide prompt' : 'Show prompt'} aria-label={`${promptOpen ? 'Hide' : 'Show'} prompt for ${track.title}`} className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-ui-raised hover:text-ui-text'><List className='h-4 w-4' /></button>
            {!archived && <button type='button' onClick={onRemix} title='Send to Remix' aria-label={`Send ${track.title} to Remix`} className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-ui-primary/10 hover:text-ui-primary'><RotateCcw className='h-4 w-4' /></button>}
            {!archived && track.bucket === 'drafts' && <div className='relative'><button type='button' onClick={() => setMenuOpen(open => !open)} aria-expanded={menuOpen} aria-label='Move draft' title='Move draft' className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-ui-raised hover:text-ui-text'><Send className='h-4 w-4' /></button>{menuOpen && <div className='absolute right-0 top-10 z-10 grid min-w-40 rounded-xl border border-ui-border bg-ui-panel p-1 shadow-xl'><button type='button' onClick={() => onMove('music')} className='rounded-lg px-3 py-2 text-left text-xs hover:bg-ui-raised'>Move to Music</button><button type='button' onClick={() => onMove('effects')} className='rounded-lg px-3 py-2 text-left text-xs hover:bg-ui-raised'>Move to Sound Effects</button></div>}</div>}
            {archived ? <button type='button' onClick={onRestore} title='Restore' aria-label={`Restore ${track.title}`} className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-emerald-500/10 hover:text-emerald-400'><RotateCcw className='h-4 w-4' /></button> : <button type='button' onClick={onArchive} title='Archive for 48 hours' aria-label={`Archive ${track.title}`} className='grid h-9 w-9 place-items-center rounded-lg transition hover:bg-red-500/10 hover:text-red-400'><Trash2 className='h-4 w-4' /></button>}
        </div>
    </article>
}

function formatTime(value: number) { if (!Number.isFinite(value) || value <= 0) return '0:00'; return `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}` }
