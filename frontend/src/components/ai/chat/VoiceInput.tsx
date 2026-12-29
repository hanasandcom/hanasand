import { useEffect, useRef, useState } from 'react'
import { AudioLines, LoaderCircle, Mic, Square } from 'lucide-react'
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
    if (audio.duration > 60) throw new RangeError()
    const pcm = encodeSpeech(audio.getChannelData(0).subarray(0, 960000))
    return transcribePcm(pcm, signal)
}

export async function transcribePcm(pcm: string, signal?: AbortSignal) {
    const body = JSON.stringify({ pcm })
    const response = await requestTranscript(() => aiClientRequest('/ai/voice/transcribe', { method: 'POST', body, signal }), signal)
    if (!response.ok) throw Error()
    const result = await response.json()
    return typeof result.text === 'string' ? result.text.trim() : ''
}

export function VoiceInput({ onText, disabled }: { onText: (text: string) => void, disabled: boolean }) {
    const picker = useRef<HTMLInputElement>(null)
    const current = useRef<MediaRecorder | null>(null)
    const cancellation = useRef<AbortController | null>(null)
    const [state, set] = useState<'idle' | 'busy' | 'recording'>('idle')
    const [error, report] = useState('')
    useEffect(() => () => {
        cancellation.current?.abort()
        current.current?.stream.getTracks().forEach(track => track.stop())
    }, [])
    async function recognize(blob: Blob, signal: AbortSignal) {
        set('busy')
        report('')
        try {
            if (blob.size > 8000000) return report('Audio must be under 8 MB.')
            const text = await transcribe(blob, signal)
            if (!signal.aborted && text) onText(text)
            else if (!signal.aborted) report('No speech detected.')
        } catch (error) {
            if (!signal.aborted) report(error instanceof RangeError ? 'Use a clip up to 60 seconds.' : 'Couldn’t transcribe audio.')
        } finally { if (!signal.aborted) set('idle') }
    }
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
                await recognize(new Blob(parts, { type: recorder.mimeType }), signal)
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
        <input ref={picker} hidden type='file' accept='audio/*' aria-label='Audio clip' onChange={event => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (!file || disabled || state !== 'idle') return
            cancellation.current = new AbortController()
            void recognize(file, cancellation.current.signal)
        }} />
        <button type='button' disabled={disabled || state !== 'idle'} aria-label='Transcribe audio clip' title='Transcribe audio clip'
            onClick={() => picker.current?.click()}
            className='grid size-9 place-items-center rounded-full text-ui-muted hover:bg-ui-raised'>
            <AudioLines size={17} />
        </button>
        {error && <span role='alert' className='text-xs text-ui-danger'>{error}</span>}
    </>
}

// Only retry the current read-only segment. A frontend cutover can drop the
// response while the worker is still decoding it and briefly returns 429.
export async function requestTranscript(request: () => Promise<Response>, signal?: AbortSignal) {
    for (let attempt = 0; ; attempt++) {
        signal?.throwIfAborted()
        try {
            const response = await request()
            if (attempt >= 4 || ![502, 503, 504].includes(response.status) && !(attempt > 0 && response.status === 429)) return response
            await response.body?.cancel()
        } catch (error) {
            if (attempt >= 4 || !(error instanceof TypeError)) throw error
        }
        signal?.throwIfAborted()
        await new Promise<void>((resolve, reject) => {
            const cancel = () => { clearTimeout(timer); reject(signal?.reason) }
            const timer = setTimeout(() => {
                signal?.removeEventListener('abort', cancel)
                resolve()
            }, 1500 * 2 ** attempt)
            signal?.addEventListener('abort', cancel, { once: true })
        })
    }
}
