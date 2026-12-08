'use client'

import Image from 'next/image'
import { useCallback, useEffect, useState } from 'react'
import { Archive, AudioLines, ChevronDown, LoaderCircle, Music2, SlidersHorizontal, Sparkles, WandSparkles, X } from 'lucide-react'
import IdentitySignInLink from '@/components/header/identitySignInLink'
import { generateTrackTitle } from './generate-track-title'
import TrackRow, { type Track } from './track-row'

type Bucket = 'drafts' | 'music' | 'effects' | 'archived'
const sections: { id: Bucket, label: string }[] = [{ id: 'drafts', label: 'Drafts' }, { id: 'music', label: 'Music' }, { id: 'effects', label: 'Sound effects' }]
const initialPrompt = 'Calm exploratory game ambience; gentle, sparse fingerpicked acoustic guitar with soft felt piano and a warm airy pad. Peaceful, curious, spacious, no drums or vocals, no dramatic build, loop-friendly.'

export default function MusicStudio() {
    const [section, setSection] = useState<Bucket>('drafts')
    const [items, setItems] = useState<Track[]>([])
    const [prompt, setPrompt] = useState(initialPrompt)
    const [lyrics, setLyrics] = useState('')
    const [thinking, setThinking] = useState(false)
    const [filters, setFilters] = useState(false)
    const [bpm, setBpm] = useState(72)
    const [duration, setDuration] = useState(135)
    const [preferencesLoaded, setPreferencesLoaded] = useState(false)
    const [status, setStatus] = useState('')
    const [busy, setBusy] = useState<'generate' | 'enhance' | ''>('')
    const [generatorReady, setGeneratorReady] = useState<boolean | null>(null)
    const [generatorMessage, setGeneratorMessage] = useState('')
    const [authRequired, setAuthRequired] = useState(false)
    const [remixSource, setRemixSource] = useState<Track | null>(null)
    const [refresh, setRefresh] = useState(0)
    const [loadError, setLoadError] = useState('')

    const loadItems = useCallback(async () => {
        setLoadError('')
        setAuthRequired(false)
        try {
            const response = await fetch(`/api/studio/music/items?bucket=${section}`, { cache: 'no-store' })
            const payload = await response.json()
            if (response.status === 401) setAuthRequired(true)
            if (!response.ok) throw new Error(readApiMessage(payload.error, 'Could not load this library.'))
            setItems(Array.isArray(payload.items) ? payload.items : [])
        } catch (error) { setLoadError(error instanceof Error ? error.message : 'Could not load this library.') }
    }, [section])
    useEffect(() => { void loadItems() }, [loadItems, refresh])
    useEffect(() => {
        let cancelled = false
        void fetch('/api/studio/music/preferences', { cache: 'no-store' }).then(async response => {
            if (!response.ok) return
            const payload = await response.json() as { preferences?: { bpm?: number, duration?: number, thinking?: boolean } }
            if (cancelled || !payload.preferences) return
            if (Number.isInteger(payload.preferences.bpm)) setBpm(Number(payload.preferences.bpm))
            if (Number.isInteger(payload.preferences.duration)) setDuration(Number(payload.preferences.duration))
            setThinking(payload.preferences.thinking === true)
        }).catch(() => undefined).finally(() => { if (!cancelled) setPreferencesLoaded(true) })
        return () => { cancelled = true }
    }, [])
    useEffect(() => {
        if (!preferencesLoaded) return
        const timeout = window.setTimeout(() => {
            void fetch('/api/studio/music/preferences', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bpm, duration, thinking }) })
        }, 450)
        return () => window.clearTimeout(timeout)
    }, [bpm, duration, thinking, preferencesLoaded])
    useEffect(() => {
        let cancelled = false
        const timeout = window.setTimeout(() => {
            if (!cancelled) {
                setGeneratorReady(false)
                setGeneratorMessage('Generator status timed out')
            }
        }, 5000)
        void fetch('/api/studio/music/status', { cache: 'no-store', signal: AbortSignal.timeout(4000) }).then(async response => {
            const data = await response.json()
            if (cancelled) return
            if (response.status === 401) {
                setGeneratorReady(false)
                setAuthRequired(true)
                setGeneratorMessage('Login required.')
                return
            }
            setGeneratorReady(response.ok && data.ready === true)
            setGeneratorMessage(response.ok && data.ready === true ? '' : 'Local generator offline')
        }).catch(() => { if (!cancelled) { setGeneratorReady(false); setGeneratorMessage('Local generator offline') } }).finally(() => window.clearTimeout(timeout))
        return () => { cancelled = true; window.clearTimeout(timeout) }
    }, [])

    async function generate() {
        if (!prompt.trim() || busy) return
        setBusy('generate'); setStatus('Starting the local generator…')
        try {
            const response = await fetch('/api/studio/music/generate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, lyrics, thinking, bpm, duration, ...(remixSource ? { remixAudio: `${remixSource.bucket}:${remixSource.id}` } : {}) }) })
            const result = await response.json()
            if (!response.ok) throw new Error(readApiMessage(result.error, 'Could not start generation.'))
            setStatus('Queued locally. Your result will be saved to Drafts.')
            const started = Date.now()
            while (Date.now() - started < 20 * 60_000) {
                await new Promise(resolve => setTimeout(resolve, 3000))
                const poll = await fetch(`/api/studio/music/generate/${encodeURIComponent(result.taskId)}`, { cache: 'no-store' })
                const state = await poll.json()
                if (state.status === 'complete') {
                    setStatus('Saved to Drafts.')
                    setSection('drafts'); setRemixSource(null); setRefresh(value => value + 1)
                    if (typeof state.itemId === 'string') void titleDraft(state.itemId, prompt, bpm)
                    return
                }
                if (!poll.ok || state.status === 'failed') throw new Error(state.error || 'Generation failed.')
                setStatus(typeof state.progress === 'string' && state.progress ? state.progress : 'Generating…')
            }
            throw new Error('Generation is still running. Check Drafts again in a moment.')
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Generation failed.') }
        finally { setBusy('') }
    }

    async function titleDraft(id: string, sourcePrompt: string, tempo: number) {
        const title = await generateTrackTitle({ audioUrl: `/api/studio/music/audio/drafts/${encodeURIComponent(id)}`, prompt: sourcePrompt, bpm: tempo })
        if (!title) return
        const response = await fetch(`/api/studio/music/items/drafts/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'rename', title }) })
        if (response.ok) setRefresh(value => value + 1)
    }
    async function enhance() {
        if (!prompt.trim() || busy) return
        setBusy('enhance'); setStatus('Enhancing caption…')
        try {
            const response = await fetch('/api/studio/music/enhance', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, lyrics }) })
            const result = await response.json()
            if (!response.ok) throw new Error(readApiMessage(result.error, 'Caption enhancement is unavailable.'))
            if (typeof result.caption === 'string') setPrompt(result.caption)
            if (typeof result.lyrics === 'string') setLyrics(result.lyrics)
            if (Number.isInteger(result.bpm)) setBpm(result.bpm)
            setStatus('Caption enhanced.')
        } catch (error) { setStatus(error instanceof Error ? error.message : 'Caption enhancement failed.') }
        finally { setBusy('') }
    }
    async function mutate(track: Track, action: 'archive' | 'restore' | 'move', destination?: 'music' | 'effects') {
        try {
            const response = await fetch(`/api/studio/music/items/${track.bucket}/${track.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...(destination ? { destination } : {}) }) })
            const result = await response.json()
            if (response.status === 401) setAuthRequired(true)
            if (!response.ok) throw new Error(readApiMessage(result.error, 'Could not update track.'))
            setRefresh(value => value + 1)
        } catch (error) { setLoadError(error instanceof Error ? error.message : 'Could not update track.') }
    }

    return <main className='h-full min-h-0 overflow-y-auto bg-ui-canvas px-4 pb-16 pt-5 text-ui-text md:px-8'>
        <div className='mx-auto max-w-6xl'>
            <header className='mb-8 flex items-center justify-between gap-4'>
                <div className='flex items-center gap-3'>
                    <Image src='/hanasand-logo-transparent.png' alt='' width={38} height={38} className='h-9 w-9 object-contain' priority />
                    <div><p className='text-[11px] font-semibold uppercase tracking-[0.22em] text-ui-muted'>Hanasand</p><h1 className='text-xl font-semibold tracking-tight'>Music</h1></div>
                </div>
            </header>
            {authRequired ? <div role='alert' className='mb-5 rounded-xl border border-red-500/25 bg-red-500/5 px-4 py-3 text-sm text-red-300'>Login required. <IdentitySignInLink returnToPath='/studio/music' className='font-semibold underline underline-offset-2'>Sign in</IdentitySignInLink></div> : generatorReady === false && <div role='alert' className='mb-5 rounded-xl border border-red-500/25 bg-red-500/5 px-4 py-3 text-sm text-red-300'>{generatorMessage || 'Local generator offline'}</div>}

            <nav aria-label='Music library' className='mb-7 flex items-center justify-between border-b border-ui-border'>
                <div className='flex gap-1 overflow-x-auto'>
                    {sections.map(item => <button key={item.id} type='button' onClick={() => setSection(item.id)} aria-pressed={section === item.id} className={`relative whitespace-nowrap px-4 py-3 text-sm transition ${section === item.id ? 'font-semibold text-ui-text' : 'text-ui-muted hover:text-ui-text'}`}>
                        {item.label}{section === item.id && <span className='absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-ui-primary' />}
                    </button>)}
                </div>
                <button type='button' onClick={() => setSection('archived')} aria-label='Archive' aria-pressed={section === 'archived'} title='Archive' className={`grid h-9 w-9 shrink-0 place-items-center rounded-full transition ${section === 'archived' ? 'bg-ui-primary/10 text-ui-primary' : 'text-ui-muted hover:bg-ui-raised hover:text-ui-text'}`}><Archive className='h-4 w-4' /></button>
            </nav>

            {section === 'drafts' && <section className='mb-8 overflow-hidden rounded-2xl border border-ui-border bg-ui-panel shadow-lg shadow-black/10'>
                <div className='grid gap-5 p-5 md:grid-cols-[minmax(0,1fr)_220px] md:p-7'>
                    <div>
                        <div className='mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-ui-muted'><Sparkles className='h-4 w-4 text-ui-primary' /> Create</div>
                        {remixSource && <div className='mb-3 flex items-center justify-between gap-3 rounded-xl border border-ui-primary/30 bg-ui-primary/5 px-3 py-2 text-sm'><span className='truncate'>Remixing <strong>{remixSource.title}</strong></span><button type='button' onClick={() => setRemixSource(null)} className='rounded-md p-1 text-ui-muted hover:text-ui-text' aria-label='Cancel remix'><X className='h-4 w-4' /></button></div>}
                        <textarea id='music-prompt' value={prompt} onChange={event => setPrompt(event.target.value)} rows={4} maxLength={4000} placeholder='A quiet nighttime forest, distant owl calls, soft wind through pine…' className='w-full resize-y rounded-xl border border-ui-border bg-ui-canvas px-4 py-3 text-sm leading-6 outline-none transition placeholder:text-ui-muted/70 focus:border-ui-primary' />
                        <div className='mt-2 flex flex-wrap items-center gap-2'>
                            <button type='button' onClick={() => void enhance()} disabled={Boolean(busy) || !prompt.trim()} className='inline-flex h-9 items-center gap-2 rounded-lg border border-ui-border bg-ui-raised px-3 text-xs font-semibold hover:border-ui-primary disabled:opacity-50'><WandSparkles className='h-4 w-4 text-ui-primary' />{busy === 'enhance' ? 'Enhancing…' : 'Enhance caption'}</button>
                            <button type='button' onClick={() => setFilters(value => !value)} aria-expanded={filters} className={`inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium ${filters ? 'bg-ui-primary/10 text-ui-primary' : 'text-ui-muted hover:bg-ui-raised hover:text-ui-text'}`}><SlidersHorizontal className='h-4 w-4' />Options<ChevronDown className={`h-3.5 w-3.5 transition ${filters ? 'rotate-180' : ''}`} /></button>
                        </div>
                        {filters && <div className='mt-4 grid gap-4 rounded-xl border border-ui-border bg-ui-canvas p-4 sm:grid-cols-3'>
                            <label className='grid gap-1.5 text-xs text-ui-muted'>Tempo <span className='flex items-center gap-2'><input type='number' min={40} max={200} value={bpm} onChange={event => setBpm(Number(event.target.value))} className='w-24 rounded-lg border border-ui-border bg-ui-panel px-3 py-2 text-sm text-ui-text' /><span>BPM</span></span></label>
                            <label className='grid gap-1.5 text-xs text-ui-muted'>Length <select value={duration} onChange={event => setDuration(Number(event.target.value))} className='rounded-lg border border-ui-border bg-ui-panel px-3 py-2 text-sm text-ui-text'><option value={15}>15 seconds</option><option value={30}>30 seconds</option><option value={60}>1 minute</option><option value={120}>2 minutes</option><option value={135}>2:15</option><option value={150}>2:30</option></select></label>
                            <label className='flex items-center gap-2 self-end pb-2 text-sm'><input type='checkbox' checked={thinking} onChange={event => setThinking(event.target.checked)} className='accent-violet-500' /> Think mode</label>
                        </div>}
                        <label htmlFor='music-lyrics' className='mt-4 block text-xs font-medium text-ui-muted'>Lyrics <span className='font-normal'>(optional)</span></label>
                        <textarea id='music-lyrics' value={lyrics} onChange={event => setLyrics(event.target.value)} rows={2} maxLength={12000} placeholder='Leave blank for instrumental music' className='mt-2 w-full resize-y rounded-xl border border-ui-border bg-ui-canvas px-4 py-3 text-sm leading-6 outline-none transition placeholder:text-ui-muted/70 focus:border-ui-primary' />
                    </div>
                    <div className='flex flex-col justify-end gap-4 md:border-l md:border-ui-border md:pl-6'>
                        <button type='button' onClick={() => void generate()} disabled={Boolean(busy) || !prompt.trim()} className='inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-ui-primary px-5 text-sm font-semibold text-ui-on-primary transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55'>
                            {busy === 'generate' ? <LoaderCircle className='h-4 w-4 animate-spin' /> : <AudioLines className='h-4 w-4' />}{busy === 'generate' ? 'Generating' : 'Generate'}
                        </button>
                    </div>
                </div>
                {status && <div className='flex items-center gap-2 border-t border-ui-border bg-ui-canvas/70 px-5 py-3 text-xs text-ui-muted' aria-live='polite'>
                    {busy === 'generate' ? <LoaderCircle className='h-3.5 w-3.5 animate-spin text-ui-primary' /> : null}{status}
                </div>}
            </section>}

            <section aria-labelledby='library-heading'>
                <div className='mb-3 flex items-end justify-between gap-3'><h2 id='library-heading' className='text-lg font-semibold'>{section === 'archived' ? 'Archive' : sections.find(item => item.id === section)?.label}</h2><button type='button' onClick={() => void loadItems()} className='rounded-lg px-3 py-2 text-xs text-ui-muted hover:bg-ui-raised hover:text-ui-text'>Refresh</button></div>
                {loadError && !authRequired ? <div className='rounded-xl border border-ui-border bg-ui-panel px-4 py-4 text-sm text-ui-muted'>{loadError}</div> : items.length === 0 ? <div className='rounded-2xl border border-dashed border-ui-border bg-ui-panel/50 px-5 py-12 text-center'><Music2 className='mx-auto h-7 w-7 text-ui-muted/70' /><p className='mt-3 text-sm font-medium'>{section === 'drafts' ? 'Your next sound starts here' : 'Nothing here yet'}</p><p className='mt-1 text-xs text-ui-muted'>{section === 'archived' ? 'Archived tracks will be available here for 48 hours.' : 'Create a track, then keep it as a draft or move it into your library.'}</p></div> : <div className='divide-y divide-ui-border overflow-hidden rounded-2xl border border-ui-border bg-ui-panel'>
                    {items.map(track => <TrackRow key={`${track.bucket}:${track.id}`} track={track} archived={section === 'archived'} onArchive={() => void mutate(track, 'archive')} onRestore={() => void mutate(track, 'restore')} onMove={destination => void mutate(track, 'move', destination)} onRemix={() => { setRemixSource(track); setPrompt(track.prompt || 'Create a new version inspired by this track.'); setSection('drafts'); window.scrollTo({ top: 0, behavior: 'smooth' }) }} />)}
                </div>}
            </section>
        </div>
    </main>
}

function readApiMessage(value: unknown, fallback: string): string {
    if (typeof value === 'string' && value.trim()) return value
    if (value && typeof value === 'object') {
        const message = (value as Record<string, unknown>).message
        if (typeof message === 'string' && message.trim()) return message
    }
    return fallback
}
