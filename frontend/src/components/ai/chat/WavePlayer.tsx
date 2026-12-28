import { useEffect, useRef, useState } from 'react'
import { ChevronDown, FileText, LoaderCircle, Pause, Play, Volume2 } from 'lucide-react'

function clock(seconds: number) {
    return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0')
}

async function waveform(file: File, bars: number) {
    const decoder = new OfflineAudioContext(1, 1, 8000)
    const buffer = await decoder.decodeAudioData(await file.arrayBuffer())
    const peaks = new Float32Array(bars)
    for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        const samples = buffer.getChannelData(channel)
        for (let i = 0; i < samples.length; i++) {
            const bin = Math.floor(i * bars / samples.length)
            peaks[bin] = Math.max(peaks[bin], Math.abs(samples[i]))
        }
    }
    const max = Math.max(.001, ...peaks)
    return Array.from(peaks, value => Math.sqrt(value / max))
}

type Props = { file: File, compact?: boolean, onPlaying?: (active: boolean) => void, initialTime?: number }

export function WavePlayer({ file, compact, onPlaying, initialTime }: Props) {
    const ref = useRef<HTMLAudioElement>(null)
    const [bars, setBars] = useState<number[]>([])
    const [duration, setDuration] = useState(0)
    const [time, setTime] = useState(0)
    const [playing, setPlaying] = useState(false)
    const [rate, setRate] = useState(1)
    const [volume, setVolume] = useState(1)
    const [error, fail] = useState(false)
    const [transcriptOpen, setTranscriptOpen] = useState(false)
    const [transcript, setTranscript] = useState('')
    const [transcribing, setTranscribing] = useState(false)
    useEffect(() => {
        const player = ref.current!
        const url = URL.createObjectURL(file)
        player.src = url
        let active = true
        waveform(file, compact ? 27 : 120).then(values => {
            if (active) setBars(values)
        }).catch(() => { /* Keep seeking available if the browser can only stream this codec. */ })
        return () => {
            active = false
            player.pause()
            URL.revokeObjectURL(url)
        }
    }, [file, compact])
    function update(value: boolean) {
        setPlaying(value)
        onPlaying?.(value)
    }
    const progress = duration ? time / duration : 0
    async function toggleTranscript() {
        if (transcriptOpen) { setTranscriptOpen(false); return }
        setTranscriptOpen(true)
        if (transcript || transcribing) return
        setTranscribing(true)
        try {
            const { audioText } = await import('../workbench/attachmentReaders')
            setTranscript(await audioText(file, 16000))
        } catch { setTranscript('Transcript unavailable for this audio file.') }
        finally { setTranscribing(false) }
    }
    if (error) return <span className='text-xs'>Audio unavailable</span>
    return <div className={compact ? 'w-full' : 'mx-auto max-w-lg py-4'}>
        <audio ref={ref} preload='metadata' onPlay={() => update(true)} onPause={() => update(false)}
            onError={() => { update(false); fail(true) }}
            onLoadedMetadata={e => {
                const media = e.currentTarget
                setDuration(Number.isFinite(media.duration) ? media.duration : 0)
                if (initialTime !== undefined && initialTime <= media.duration) {
                    media.currentTime = initialTime
                    setTime(initialTime)
                }
            }}
            onTimeUpdate={e => setTime(e.currentTarget.currentTime)}/>
        <div className='flex items-center justify-center gap-2'>
            <button type='button' aria-label={(playing ? 'Pause ' : 'Play ') + file.name}
                className='grid size-7 place-items-center rounded-full bg-violet-400/20 text-violet-400 hover:bg-violet-400/30'
                onClick={() => playing ? ref.current?.pause() : void ref.current?.play().catch(() => fail(true))}>
                {playing ? <Pause size={13} fill='currentColor'/> : <Play size={13} fill='currentColor'/>}
            </button>
            <span className='text-[10px] tabular-nums text-ui-muted'>{clock(time || duration)}</span>
            {!compact && <>
                <button type='button' className='rounded-full px-2 py-1 text-[10px] text-ui-muted hover:bg-ui-muted/10'
                    aria-label='Playback speed' onClick={() => {
                        const next = rate >= 2 ? .75 : rate + .25
                        setRate(next)
                        if (ref.current) ref.current.playbackRate = next
                    }}>{rate}×</button>
                <Volume2 aria-hidden size={14} className='text-ui-muted'/>
                <input aria-label='Volume' type='range' min={0} max={1} step='.05' value={volume}
                    className='w-16 accent-violet-400' onChange={e => {
                        const next = Number(e.target.value)
                        setVolume(next)
                        if (ref.current) ref.current.volume = next
                    }}/>
            </>}
        </div>
        <div className={`relative flex items-center gap-px ${compact ? 'h-7' : 'mt-3 h-16'}`}>
            {bars.length ? bars.map((value, i) => <span key={i} aria-hidden
                className={`flex-1 rounded-full ${i < bars.length * progress ? 'bg-violet-400' : 'bg-violet-400/45'}`}
                style={{ height: Math.max(2, value * (compact ? 21 : 58)) }}/>) :
                <div className='h-1 w-full rounded-full bg-violet-400/30'/>}
            <input type='range' min={0} max={duration} step='any' value={time} disabled={!duration}
                aria-label={'Seek ' + file.name} aria-valuetext={clock(time) + ' of ' + clock(duration)}
                className='absolute inset-0 m-0 h-full w-full cursor-pointer opacity-0'
                onChange={e => { ref.current!.currentTime = e.target.valueAsNumber; setTime(e.target.valueAsNumber) }}/>
        </div>
        {!compact && <div className='mt-2 border-t border-ui-border/70 pt-2'>
            <button type='button' aria-expanded={transcriptOpen} onClick={() => void toggleTranscript()}
                className='flex items-center gap-1.5 text-xs text-ui-muted hover:text-ui-text'>
                <FileText size={14}/><span>{transcriptOpen ? 'Hide transcript' : 'Show transcript'}</span>
                {transcribing ? <LoaderCircle size={13} className='animate-spin'/> :
                    <ChevronDown size={13} className={transcriptOpen ? 'rotate-180 transition' : 'transition'}/>}
            </button>
            {transcriptOpen && <p className='mt-2 max-h-32 overflow-auto whitespace-pre-wrap text-xs leading-5 text-ui-muted'>
                {transcribing ? 'Transcribing…' : transcript}
            </p>}
        </div>}
    </div>
}
