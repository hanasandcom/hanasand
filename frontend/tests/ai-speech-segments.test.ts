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

test('progress counts recognized audio time and includes trailing silence', async () => {
    const audio = new Float32Array(45 * 16000)
    audio.fill(.5, 0, 32 * 16000)
    const times: number[] = []
    await transcribeSegments(audio, async () => 'speech', undefined, { report(progress) {
        if (progress.stage !== 'transcribing') throw Error('Expected transcription progress')
        expect(progress.duration).toBe(45)
        times.push(progress.elapsed)
    } })
    expect(times[0]).toBe(0)
    expect(times[1]).toBe(20)
    expect(times.at(-1)).toBe(45)
    expect(times).toEqual([...times].sort((a, b) => a - b))
})

test('cancelling a pending transcript prevents later segments and partial results', async () => {
    const controller = new AbortController()
    let count = 0
    const pending = transcribeSegments(new Float32Array(63 * 16000).fill(.5), async () => {
        count++
        controller.abort()
        return 'partial'
    }, undefined, { signal: controller.signal })
    await expect(pending).rejects.toHaveProperty('name', 'AbortError')
    expect(count).toBe(1)
})

test('a gateway interruption retries the segment while ordinary denials and cancellation stop immediately', async () => {
    const { requestTranscript } = await import('../src/components/ai/chat/VoiceInput')
    let calls = 0
    const response = await requestTranscript(async () => new Response('', { status: ++calls === 1 ? 502 : 200 }))
    expect(response.status).toBe(200)
    expect(calls).toBe(2)
    for (const status of [401, 403, 429]) {
        expect((await requestTranscript(async () => new Response('', { status }))).status).toBe(status)
    }
    const controller = new AbortController()
    const pending = requestTranscript(async () => new Response('', { status: 503 }), controller.signal)
    controller.abort(new Error('Cancelled'))
    await expect(pending).rejects.toThrow('Cancelled')
})
