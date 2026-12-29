export type ReadingProgress = { stage: 'preparing' | 'decoding' }
    | { stage: 'transcribing', elapsed: number, duration: number }
export type AttachmentProgressState = ReadingProgress | { stage: 'uploading', loadedBytes: number, totalBytes: number }
export type ReadingOptions = { signal?: AbortSignal, report?: (progress: ReadingProgress) => void }

export async function pdfText(file: File, images: string[], limit = Number.POSITIVE_INFINITY, signal?: AbortSignal) {
    const pdf = await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc = '/chat-pdf.worker.mjs?v=' + pdf.version
    const task = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, maxImageSize: 16000000 })
    task.onPassword = () => { void task.destroy() }
    try {
        const doc = await task.promise
        const parts = []
        let length = 0
        for (let n = 1; n <= doc.numPages && length < limit; n++) {
            signal?.throwIfAborted()
            const page = await doc.getPage(n)
            const content = await page.getTextContent()
            let text = content.items.map(item => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join('').trim()
            if (!text && images.length < 4) {
                const canvas = document.createElement('canvas')
                const size = page.getViewport({ scale: 1 })
                const viewport = page.getViewport({ scale: 1300 / Math.max(size.width, size.height) })
                canvas.width = viewport.width
                canvas.height = viewport.height
                await page.render({ canvas, viewport }).promise
                images.push(canvas.toDataURL('image/jpeg', 0.82))
                text = 'See attached page image ' + images.length
            }
            parts.push('Page ' + n + ' of ' + doc.numPages + '\n' + (text || 'No readable text'))
            length += parts.at(-1)!.length
            page.cleanup()
        }
        if (parts.length < doc.numPages) parts.push('Remaining pages omitted')
        return parts.join('\n')
    } finally { await task.destroy() }
}

export async function audioText(file: File, limit = Number.POSITIVE_INFINITY, options: ReadingOptions = {}) {
    const { signal, report } = options
    signal?.throwIfAborted()
    report?.({ stage: 'decoding' })
    const { encodeSpeech, transcribePcm } = await import('../chat/VoiceInput')
    const decoder = new OfflineAudioContext(1, 1, 16000)
    const bytes = await file.arrayBuffer()
    signal?.throwIfAborted()
    const audio = await decoder.decodeAudioData(bytes)
    signal?.throwIfAborted()
    const channel = audio.getChannelData(0)
    for (let c = 1; c < audio.numberOfChannels; c++) {
        const other = audio.getChannelData(c)
        for (let i = 0; i < channel.length; i++) channel[i] += other[i]
    }
    if (audio.numberOfChannels > 1) for (let i = 0; i < channel.length; i++) channel[i] /= audio.numberOfChannels
    return transcribeSegments(channel, segment => transcribePcm(encodeSpeech(segment), signal), limit, options)
}

// Keep base64 requests below 1 MB, including the JSON envelope. Prefer a pause
// before the boundary so words are not split between independent decodes.
export async function transcribeSegments(channel: Float32Array, recognize: (samples: Float32Array) => Promise<string>,
    limit = Number.POSITIVE_INFINITY, { signal, report }: ReadingOptions = {}) {
    signal?.throwIfAborted()
    const rate = 16000
    const progress = (offset: number) => report?.({ stage: 'transcribing', elapsed: offset / rate, duration: channel.length / rate })
    progress(0)
    const lines: string[] = []
    let length = 0
    for (let offset = 0; offset < channel.length;) {
        const previousEnd = offset
        while (offset < channel.length && Math.abs(channel[offset]) < .002) offset++
        if (offset >= channel.length) {
            progress(offset)
            break
        }
        const start = Math.max(previousEnd, offset - 1600)
        let end = Math.min(channel.length, start + 20 * rate)
        if (end < channel.length) {
            let silence = 0
            for (let i = end - 1; i >= start + 12 * rate; i--) {
                silence = Math.abs(channel[i]) < .002 ? silence + 1 : 0
                if (silence >= 2400) { end = i + 1200; break }
            }
        }
        offset = end
        while (end > start && Math.abs(channel[end - 1]) < .002) end--
        const chunk = channel.slice(start, Math.min(offset, end + 1600))
        const samples = chunk.length >= 3200 ? chunk : new Float32Array(3200)
        if (samples !== chunk) samples.set(chunk)
        signal?.throwIfAborted()
        const words = await recognize(samples)
        signal?.throwIfAborted()
        progress(offset)
        const line = '[' + Number((start / rate).toFixed(2)) + 's] ' + (words || 'No speech detected')
        lines.push(line)
        length += line.length
        if (length >= limit && offset < channel.length) {
            lines.push('[Transcript may be incomplete due to the context limit.]')
            break
        }
    }
    return lines.join('\n') || 'No speech detected'
}
