export async function summarizeAudio(url: string) {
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
            const start = Math.floor(((audio.duration * (index + 0.5)) / samples) * rate)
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
        return [
            `Estimated melodic notes: ${notes.join(' → ') || 'no stable pitched lead detected'}.`,
            `Average sampled energy: ${(energyTotal / samples).toFixed(4)}.`,
            `Length: ${Math.round(audio.duration)} seconds.`,
        ].join(' ')
    } finally {
        await context.close()
    }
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
        const score = cross / Math.sqrt(left * right || 1)
        if (score > bestScore) {
            bestScore = score
            bestLag = lag
        }
    }
    if (bestScore < 0.45 || !bestLag) return 0
    return Math.round(69 + 12 * Math.log2(sampleRate / bestLag / 440))
}

function noteName(midi: number) {
    return (
        ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][((midi % 12) + 12) % 12] +
        Math.floor(midi / 12 - 1)
    )
}
