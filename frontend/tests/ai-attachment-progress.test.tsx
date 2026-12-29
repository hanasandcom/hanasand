import { expect, spyOn, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { AttachmentProgress } from '../src/components/ai/chat/AttachmentProgress'
import * as readers from '../src/components/ai/workbench/attachmentReaders'
import { buildAttachmentContext } from '../src/components/ai/workbench/attachmentContext'

test('the attachment indicator transitions from upload bytes to elapsed audio', () => {
    function render(progress: readers.AttachmentProgressState) {
        return renderToStaticMarkup(createElement(AttachmentProgress, { progress }))
    }
    const uploading = render({ stage: 'uploading', loadedBytes: 1024, totalBytes: 2048 })
    expect(uploading).toContain('Uploading 1 KB / 2 KB')
    expect(uploading).toContain('Cancel upload')
    expect(render({ stage: 'preparing' })).toContain('Preparing attachments')
    expect(render({ stage: 'decoding' })).toContain('Decoding audio')
    const audio = render({ stage: 'transcribing', elapsed: 75, duration: 300 })
    expect(audio).toContain('Transcribing 1:15 / 5:00')
    expect(audio).toContain('width:25%')
    expect(audio).toContain('Cancel preparation')
    expect(audio).not.toContain('Uploading')
})

test('aborted audio extraction propagates cancellation and a retry re-reads the same file', async () => {
    const controller = new AbortController()
    const file = new File(['example'], 'recording.mp3')
    const stages: string[] = []
    const read = spyOn(readers, 'audioText').mockImplementationOnce(async (_, __, options) => {
        expect(options?.signal).toBe(controller.signal)
        options?.report?.({ stage: 'decoding' })
        controller.abort()
        throw controller.signal.reason
    }).mockResolvedValue('Complete transcript')
    try {
        const first = buildAttachmentContext([], undefined, [file], [], '', [], {
            signal: controller.signal, report: p => stages.push(p.stage),
        })
        await expect(first).rejects.toHaveProperty('name', 'AbortError')
        expect(stages).toEqual(['preparing', 'decoding'])
        const retry = await buildAttachmentContext([], undefined, [file], [])
        expect(retry.text).toContain('Complete transcript')
        expect(read).toHaveBeenCalledTimes(2)
    } finally { read.mockRestore() }
})
