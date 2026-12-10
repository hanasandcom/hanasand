'use client'

import {
    AudioLines,
    ChevronDown,
    LoaderCircle,
    SlidersHorizontal,
    Sparkles,
    Tags,
    WandSparkles,
    X,
} from 'lucide-react'
import type { Track } from './track-row'
import GenerationOptions from './generation-options'

type Props = {
    prompt: string
    lyrics: string
    lyricsOpen: boolean
    optionsOpen: boolean
    bpm: number
    duration: number
    thinking: boolean
    busy: '' | 'generate' | 'enhance'
    status: string
    remixSource: Track | null
    onPromptChange: (value: string) => void
    onLyricsChange: (value: string) => void
    onLyricsToggle: () => void
    onOptionsToggle: () => void
    onBpmChange: (value: number) => void
    onDurationChange: (value: number) => void
    onThinkingChange: (value: boolean) => void
    onGenerate: () => void
    onEnhance: () => void
    onCancelRemix: () => void
}

export default function MusicGenerationPanel(props: Props) {
    return (
        <section
            aria-labelledby='music-create-heading'
            className='flex min-h-0 flex-col overflow-hidden rounded-2xl border border-ui-border bg-ui-panel shadow-lg shadow-black/10'
        >
            <div
                className={[
                    'flex items-center gap-2 border-b border-ui-border px-5 py-3',
                    'text-xs font-medium uppercase tracking-[0.16em] text-ui-muted',
                ].join(' ')}
            >
                <Sparkles className='h-4 w-4 text-ui-primary' />
                <h2 id='music-create-heading'>Create</h2>
            </div>
            <div className='min-h-0 flex-1 overflow-y-auto p-4 md:p-5'>
                {props.remixSource ? (
                    <div
                        className={[
                            'mb-3 flex items-center justify-between gap-3 rounded-xl border',
                            'border-ui-primary/30 bg-ui-primary/5 px-3 py-2 text-sm',
                        ].join(' ')}
                    >
                        <span className='truncate'>
                            Remixing <strong>{props.remixSource.title}</strong>
                        </span>
                        <button
                            type='button'
                            onClick={props.onCancelRemix}
                            className='rounded-md p-1 text-ui-muted hover:text-ui-text'
                            aria-label='Cancel remix'
                        >
                            <X className='h-4 w-4' />
                        </button>
                    </div>
                ) : null}
                <label htmlFor='music-prompt' className='sr-only'>
                    Generation prompt
                </label>
                <textarea
                    id='music-prompt'
                    value={props.prompt}
                    onChange={event => props.onPromptChange(event.target.value)}
                    rows={5}
                    maxLength={4000}
                    placeholder='A quiet nighttime forest, distant owl calls, soft wind through pine…'
                    className={[
                        'w-full resize-y rounded-xl border border-ui-border bg-ui-canvas px-4 py-3',
                        'text-sm leading-6 outline-none transition placeholder:text-ui-muted/70',
                        'focus:border-ui-primary',
                    ].join(' ')}
                />
                <div className='mt-3 flex flex-wrap items-center gap-2'>
                    <button
                        type='button'
                        onClick={props.onEnhance}
                        disabled={Boolean(props.busy) || !props.prompt.trim()}
                        className={[
                            'inline-flex h-9 items-center gap-2 rounded-lg border border-ui-border',
                            'bg-ui-raised px-3 text-xs font-semibold hover:border-ui-primary',
                            'disabled:opacity-50',
                        ].join(' ')}
                    >
                        <WandSparkles className='h-4 w-4 text-ui-primary' />
                        {props.busy === 'enhance' ? 'Enhancing…' : 'Enhance caption'}
                    </button>
                    <button
                        type='button'
                        onClick={props.onLyricsToggle}
                        aria-expanded={props.lyricsOpen}
                        className={[
                            'inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium',
                            props.lyricsOpen
                                ? 'bg-ui-primary/10 text-ui-primary'
                                : 'text-ui-muted hover:bg-ui-raised hover:text-ui-text',
                        ].join(' ')}
                    >
                        <Tags className='h-4 w-4' />
                        Lyrics (optional)
                    </button>
                    <button
                        type='button'
                        onClick={props.onOptionsToggle}
                        aria-expanded={props.optionsOpen}
                        className={[
                            'inline-flex h-9 items-center gap-2 rounded-lg px-3 text-xs font-medium',
                            props.optionsOpen
                                ? 'bg-ui-primary/10 text-ui-primary'
                                : 'text-ui-muted hover:bg-ui-raised hover:text-ui-text',
                        ].join(' ')}
                    >
                        <SlidersHorizontal className='h-4 w-4' />
                        Options
                        <ChevronDown
                            className={`h-3.5 w-3.5 transition ${props.optionsOpen ? 'rotate-180' : ''}`}
                        />
                    </button>
                    <button
                        type='button'
                        onClick={props.onGenerate}
                        disabled={Boolean(props.busy) || !props.prompt.trim()}
                        className={[
                            'ml-auto inline-flex h-9 items-center justify-center gap-2 rounded-lg',
                            'bg-ui-primary px-4 text-xs font-semibold text-ui-on-primary',
                            'transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55',
                        ].join(' ')}
                    >
                        {props.busy === 'generate' ? (
                            <LoaderCircle className='h-4 w-4 animate-spin' />
                        ) : (
                            <AudioLines className='h-4 w-4' />
                        )}
                        {props.busy === 'generate' ? 'Generating' : 'Generate'}
                    </button>
                </div>
                <GenerationOptions
                    lyrics={props.lyrics}
                    lyricsOpen={props.lyricsOpen}
                    optionsOpen={props.optionsOpen}
                    bpm={props.bpm}
                    duration={props.duration}
                    thinking={props.thinking}
                    onLyricsChange={props.onLyricsChange}
                    onBpmChange={props.onBpmChange}
                    onDurationChange={props.onDurationChange}
                    onThinkingChange={props.onThinkingChange}
                />
                {props.status ? (
                    <div
                        className={[
                            'mt-4 flex items-center gap-2 rounded-xl border border-ui-border',
                            'bg-ui-canvas/70 px-4 py-3 text-xs text-ui-muted',
                        ].join(' ')}
                        aria-live='polite'
                    >
                        {props.busy === 'generate' ? (
                            <LoaderCircle className='h-3.5 w-3.5 animate-spin text-ui-primary' />
                        ) : null}
                        {props.status}
                    </div>
                ) : null}
            </div>
        </section>
    )
}
