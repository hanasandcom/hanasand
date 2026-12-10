'use client'

type Props = {
    lyrics: string
    lyricsOpen: boolean
    optionsOpen: boolean
    bpm: number
    duration: number
    thinking: boolean
    onLyricsChange: (value: string) => void
    onBpmChange: (value: number) => void
    onDurationChange: (value: number) => void
    onThinkingChange: (value: boolean) => void
}

export default function GenerationOptions(props: Props) {
    return (
        <>
            {props.lyricsOpen ? (
                <div className='mt-4'>
                    <label
                        htmlFor='music-lyrics'
                        className='mb-2 block text-xs font-medium text-ui-muted'
                    >
                        Lyrics <span className='font-normal'>(optional)</span>
                    </label>
                    <textarea
                        id='music-lyrics'
                        value={props.lyrics}
                        onChange={event => props.onLyricsChange(event.target.value)}
                        rows={4}
                        maxLength={12000}
                        placeholder='Leave blank for instrumental music'
                        className={[
                            'w-full resize-y rounded-xl border border-ui-border bg-ui-canvas px-4 py-3',
                            'text-sm leading-6 outline-none transition placeholder:text-ui-muted/70',
                            'focus:border-ui-primary',
                        ].join(' ')}
                    />
                </div>
            ) : null}
            {props.optionsOpen ? (
                <div className='mt-4 grid gap-4 rounded-xl border border-ui-border bg-ui-canvas p-4 sm:grid-cols-3'>
                    <label className='grid gap-1.5 text-xs text-ui-muted'>
                        Tempo
                        <span className='flex items-center gap-2'>
                            <input
                                type='number'
                                min={40}
                                max={200}
                                value={props.bpm}
                                onChange={event => props.onBpmChange(Number(event.target.value))}
                                className='w-24 rounded-lg border border-ui-border bg-ui-panel px-3 py-2 text-sm text-ui-text'
                            />
                            <span>BPM</span>
                        </span>
                    </label>
                    <label className='grid gap-1.5 text-xs text-ui-muted'>
                        Length
                        <select
                            value={props.duration}
                            onChange={event =>
                                props.onDurationChange(Number(event.target.value))
                            }
                            className='rounded-lg border border-ui-border bg-ui-panel px-3 py-2 text-sm text-ui-text'
                        >
                            <option value={15}>15 seconds</option>
                            <option value={30}>30 seconds</option>
                            <option value={60}>1 minute</option>
                            <option value={120}>2 minutes</option>
                            <option value={135}>2:15</option>
                            <option value={150}>2:30</option>
                        </select>
                    </label>
                    <label className='flex items-center gap-2 self-end pb-2 text-sm'>
                        <input
                            type='checkbox'
                            checked={props.thinking}
                            onChange={event => props.onThinkingChange(event.target.checked)}
                            className='accent-violet-500'
                        />
                        Think mode
                    </label>
                </div>
            ) : null}
        </>
    )
}
