import { expect, test } from 'bun:test'
import { loadWithFallback } from '../src/app/studio/previewFallback'

test('uses the older preview when the authored model fails', async () => {
    const calls: string[] = []
    await loadWithFallback(async () => { throw new Error('missing') }, async () => { calls.push('fallback') }, () => false, () => calls.push('notice'))
    expect(calls).toEqual(['notice', 'fallback'])
})

test('does not start fallback after the preview is closed', async () => {
    let called = false
    await loadWithFallback(async () => { throw new Error('missing') }, async () => { called = true }, () => true, () => { called = true })
    expect(called).toBe(false)
})
