import config from '@/config'
import { createWorkbenchSocket } from '@/components/ai/workbench/workbenchSocket'

type TrackTitleInput = { audioUrl: string, prompt: string, bpm: number }

export async function generateTrackTitle({ audioUrl, prompt, bpm }: TrackTitleInput): Promise<string | null> {
    try {
        const audioSummary = await summarizeAudio(audioUrl)
        const socket = createWorkbenchSocket(`${config.url.api_client_wss}/client/ws/gpt`)
        const conversationId = `music-title-${crypto.randomUUID()}`
        const modelTitle = await new Promise<string | null>(resolve => {
            const timeout = window.setTimeout(() => finish(null), 12000)
            let settled = false
            function finish(value: string | null) {
                if (settled) return
                settled = true
                window.clearTimeout(timeout)
                socket.close()
                resolve(value)
            }
            socket.addEventListener('open', () => socket.send(JSON.stringify({
                type: 'prompt_request',
                conversationId,
                clientName: 'Hanasand Music Title',
                priority: 'instant',
                maxTokens: 32,
                temperature: 0.45,
                messages: [
                    { role: 'system', content: 'Name a generated song. Return only one memorable title of 1 to 3 words. No quotes, punctuation, explanation, or words copied as a long phrase from the prompt. Use the supplied prompt, tempo, and audio melody/timbre clues.' },
                    { role: 'user', content: `Original music prompt: ${prompt.slice(0, 1200)}\nBPM: ${bpm}\nAudio-derived melody and texture: ${audioSummary}` },
                ],
            })))
            socket.addEventListener('message', event => {
                try {
                    const message = JSON.parse(String(event.data)) as { type?: string, conversationId?: string, content?: string, error?: string }
                    if (message.conversationId !== conversationId) return
                    if (message.type === 'prompt_complete') finish(normalizeTitle(message.content))
                    if (message.type === 'prompt_error') finish(null)
                } catch { finish(null) }
            })
            socket.addEventListener('error', () => finish(null))
            socket.addEventListener('close', () => { if (!settled) finish(null) })
        })
        return modelTitle || suggestLocalTitle(prompt, bpm, audioSummary)
    } catch { return suggestLocalTitle(prompt, bpm, 'melody unavailable') }
}

function suggestLocalTitle(prompt: string, bpm: number, melody: string) {
    const text = prompt.toLowerCase()
    const mood = text.match(/\b(calm|peaceful|quiet|gentle|dreamy|bright|hopeful|mysterious|dark|playful|soothing|curious|warm|melancholic)\b/)?.[1]
    const scene = text.match(/\b(coast|coastal|ocean|forest|woods|mountain|desert|meadow|river|rain|night|dawn|journey|exploratory|exploration|adventure)\b/)?.[1]
    const tone = mood === 'peaceful' || mood === 'quiet' || mood === 'calm' ? 'Still'
        : mood === 'gentle' || mood === 'soothing' ? 'Soft'
            : mood === 'mysterious' || mood === 'dark' ? 'Hidden'
                : mood === 'bright' || mood === 'hopeful' ? 'Golden'
                    : mood === 'dreamy' ? 'Drifting' : mood === 'curious' ? 'Wanderer' : 'Ambient'
    const place = scene?.replace(/^(coastal|woods|exploratory|exploration|adventure)$/i, value => ({ coastal: 'Shore', woods: 'Forest', exploratory: 'Path', exploration: 'Path', adventure: 'Journey' }[value] || value))
    if (place) return `${tone} ${place[0].toUpperCase()}${place.slice(1)}`
    const pitchHint = melody.match(/notes across the track: ([A-G♯ →0-9]+)/)?.[1]?.split(' → ')[0]
    return pitchHint ? `${tone} ${pitchHint}` : bpm < 85 ? 'Slow Lantern' : bpm > 125 ? 'Bright Current' : 'Quiet Journey'
}

function normalizeTitle(value?: string) {
    const title = value?.trim().replace(/^["'`\s]+|["'`\s]+$/g, '').replace(/[.!?]+$/, '').replace(/\s+/g, ' ')
    if (!title || title.length > 80 || title.split(' ').length > 3 || /\n|https?:|```/.test(title)) return null
    return title
}

async function summarizeAudio(url: string) {
    const response = await fetch(url, { cache: 'no-store' })
    if (!response.ok) throw new Error('Audio unavailable')
    const bytes = await response.arrayBuffer()
    const context = new AudioContext()
    try {
        const audio = await context.decodeAudioData(bytes)
        const channel = audio.getChannelData(0)
        const rate = audio.sampleRate
        const frame = 4096
        const samples = 9
        const notes: string[] = []
        let energyTotal = 0
        for (let index = 0; index < samples; index += 1) {
            const start = Math.floor((audio.duration * (index + 0.5) / samples) * rate)
            const window = new Float32Array(frame)
            let energy = 0
            for (let i = 0; i < frame; i += 1) {
                const value = channel[Math.min(channel.length - 1, start + i)] || 0
                window[i] = value
                energy += value * value
            }
            energyTotal += energy / frame
            const midi = estimatePitch(window, rate)
            if (midi) notes.push(noteName(midi))
        }
        return `Estimated melodic notes across the track: ${notes.join(' → ') || 'no stable pitched lead detected'}. Average sampled energy: ${(energyTotal / samples).toFixed(4)}; length: ${Math.round(audio.duration)} seconds.`
    } finally { await context.close() }
}

function estimatePitch(samples: Float32Array, sampleRate: number) {
    const minLag = Math.floor(sampleRate / 1000)
    const maxLag = Math.min(Math.floor(sampleRate / 65), samples.length / 2)
    let bestLag = 0
    let bestScore = 0
    for (let lag = minLag; lag <= maxLag; lag += 1) {
        let cross = 0
        let left = 0
        let right = 0
        for (let i = 0; i < samples.length - lag; i += 4) {
            const a = samples[i]
            const b = samples[i + lag]
            cross += a * b
            left += a * a
            right += b * b
        }
        const score = cross / Math.sqrt((left * right) || 1)
        if (score > bestScore) { bestScore = score; bestLag = lag }
    }
    if (bestScore < 0.45 || !bestLag) return 0
    return Math.round(69 + 12 * Math.log2((sampleRate / bestLag) / 440))
}

function noteName(midi: number) {
    return ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][((midi % 12) + 12) % 12] + Math.floor(midi / 12 - 1)
}
