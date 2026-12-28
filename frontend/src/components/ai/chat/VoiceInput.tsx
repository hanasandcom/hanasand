import { useEffect, useRef, useState } from 'react'
import { LoaderCircle, Mic, Square } from 'lucide-react'
import { aiClientRequest } from '@/utils/ai/client'

export function encodeSpeech(samples: Float32Array) {
    const bytes = new DataView(new ArrayBuffer(samples.length * 2))
    samples.forEach((sample, i) => bytes.setInt16(i * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true))
    let raw = ''
    const data = new Uint8Array(bytes.buffer)
    for (let i = 0; i < data.length; i += 8192) raw += String.fromCharCode(...data.subarray(i, i + 8192))
    return btoa(raw)
}

async function transcribe(blob: Blob, signal: AbortSignal) {
    const decoder = new OfflineAudioContext(1, 1, 16000)
    const audio = await decoder.decodeAudioData(await blob.arrayBuffer())
    const pcm = encodeSpeech(audio.getChannelData(0).subarray(0, 960000))
    const response = await aiClientRequest('/ai/voice/transcribe', { method: 'POST', body: JSON.stringify({ pcm }), signal })
    if (!response.ok) throw Error()
    const result = await response.json()
    return typeof result.text === 'string' ? result.text.trim() : ''
}

export function VoiceInput({ onText, disabled }: { onText: (text: string) => void, disabled: boolean }) {
    const current = useRef<MediaRecorder | null>(null)
    const cancellation = useRef<AbortController | null>(null)
    const [state, set] = useState<'idle' | 'busy' | 'recording'>('idle')
    const [error, report] = useState('')
    useEffect(() => () => {
        cancellation.current?.abort()
        current.current?.stream.getTracks().forEach(track => track.stop())
    }, [])
    async function toggle() {
        if (current.current) return current.current.stop()
        const controller = new AbortController()
        cancellation.current = controller
        const { signal } = controller
        set('busy')
        report('')
        let stream: MediaStream | undefined
        try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } })
            if (signal.aborted) return stream.getTracks().forEach(track => track.stop())
            const recorder = new MediaRecorder(stream)
            current.current = recorder
            const parts: Blob[] = []
            recorder.ondataavailable = event => parts.push(event.data)
            recorder.onstop = async () => {
                clearTimeout(timer)
                recorder.stream.getTracks().forEach(track => track.stop())
                current.current = null
                if (signal.aborted) return
                set('busy')
                try {
                    const text = await transcribe(new Blob(parts, { type: recorder.mimeType }), signal)
                    if (!signal.aborted && text) onText(text)
                    else if (!signal.aborted) report('No speech detected.')
                } catch { if (!signal.aborted) report('Couldn’t transcribe audio.') }
                finally { if (!signal.aborted) set('idle') }
            }
            recorder.start()
            const timer = setTimeout(() => { if (recorder.state === 'recording') recorder.stop() }, 59000)
            set('recording')
        } catch {
            stream?.getTracks().forEach(track => track.stop())
            current.current = null
            report('Microphone unavailable.')
            set('idle')
        }
    }
    const label = state === 'recording' ? 'Stop dictation' : state === 'busy' ? 'Processing audio' : 'Dictate message'
    return <>
        <button type='button' disabled={state === 'busy' || (disabled && state === 'idle')} aria-label={label} title={label}
            onClick={toggle} className='grid size-9 place-items-center rounded-full text-ui-muted hover:bg-ui-raised'>
            {state === 'recording' ? <Square size={16} className='fill-current text-ui-danger' />
                : state === 'busy' ? <LoaderCircle size={16} className='animate-spin' /> : <Mic size={17} />}
        </button>
        {error && <span role='alert' className='text-xs text-ui-danger'>{error}</span>}
    </>
}
