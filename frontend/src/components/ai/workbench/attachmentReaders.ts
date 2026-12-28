export async function pdfText(file: File, images: string[], limit: number) {
    const pdf = await import('pdfjs-dist')
    pdf.GlobalWorkerOptions.workerSrc = '/chat-pdf.worker.mjs?v=' + pdf.version
    const task = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, maxImageSize: 16000000 })
    task.onPassword = () => { void task.destroy() }
    try {
        const doc = await task.promise
        const parts = []
        let length = 0
        for (let n = 1; n <= doc.numPages && length < limit; n++) {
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

export async function audioText(file: File, limit: number) {
    const { encodeSpeech, transcribePcm } = await import('../chat/VoiceInput')
    const decoder = new OfflineAudioContext(1, 1, 16000)
    const audio = await decoder.decodeAudioData(await file.arrayBuffer())
    const channel = audio.getChannelData(0)
    for (let c = 1; c < audio.numberOfChannels; c++) {
        const other = audio.getChannelData(c)
        for (let i = 0; i < channel.length; i++) channel[i] += other[i]
    }
    if (audio.numberOfChannels > 1) for (let i = 0; i < channel.length; i++) channel[i] /= audio.numberOfChannels
    let text = ''
    for (let offset = 0; offset < channel.length; offset += 55 * 16000) {
        if (text.length >= limit) break
        const segment = channel.subarray(offset, offset + 55 * 16000)
        const words = await transcribePcm(encodeSpeech(segment))
        text += '[' + offset / 16000 + 's] ' + (words || 'No speech detected') + '\n'
    }
    if (text.length >= limit && channel.length > 0) text += '[Transcript may be incomplete due to the context limit.]'
    return text
}
