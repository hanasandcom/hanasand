import { test, expect } from 'bun:test'
import { transcribeSegments } from '../src/components/ai/workbench/attachmentReaders'

test('skip long silence while retaining original seek time and padding short tails', async () => {
    const audio = new Float32Array(58 * 16000 + 160)
    audio.fill(.4, 58 * 16000)
    const calls: number[] = []
    const text = await transcribeSegments(audio, async chunk => { calls.push(chunk.length); return 'beacon' })
    expect(calls).toEqual([3200])
    expect(text).toBe('[57.9s] beacon')
})

test('long speech uses bounded segments and preserves the end', async () => {
    const audio = new Float32Array(63 * 16000).fill(.5)
    let count = 0
    const text = await transcribeSegments(audio, async chunk => {
        expect(chunk.length).toBeLessThanOrEqual(320000)
        return 'part' + ++count
    })
    expect(text).toContain('part4')
})
