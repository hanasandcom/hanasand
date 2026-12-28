import { expect, test } from 'bun:test'
import { markInferenceProgress, markInferenceStarted } from '../src/components/ai/workbench/inferenceTiming'

test('inference timing separates attachment retrieval, queue delay, first token, and completion', () => {
    const attachment = { submittedAt: 1000, attachmentRetrievalMs: 450, attachmentExtractionMs: 1200 }
    const started = markInferenceStarted(attachment, 1500)
    expect(started.queueMs).toBe(500)
    const firstToken = markInferenceProgress(started, 2800, false)
    expect(firstToken.firstTokenMs).toBe(1800)
    expect(firstToken.modelMs).toBe(1300)
    const complete = markInferenceProgress(firstToken, 6100, true)
    expect(complete.firstTokenMs).toBe(1800)
    expect(complete.completedMs).toBe(5100)
    expect(complete.modelMs).toBe(4600)
})

test('total and first token include preparation without counting it as queue time', () => {
    const started = markInferenceStarted({ requestedAt: 200, submittedAt: 15000 }, 15100)
    const complete = markInferenceProgress(started, 16300, true)
    expect(complete.queueMs).toBe(100)
    expect(complete.firstTokenMs).toBe(16100)
    expect(complete.completedMs).toBe(16100)
    expect(complete.modelMs).toBe(1200)
})
