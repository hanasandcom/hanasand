import { expect, test } from 'bun:test'
import { saveWithRetries } from '../src/app/studio/saveWithRetries'

test('retries failed saves over three 1.7 second windows', async () => {
    let clock = 0
    let calls = 0
    const wait = async (ms: number) => { clock += ms }
    await expect(saveWithRetries(async timeout => { calls++; expect(timeout).toBe(1700); throw new Error('offline') }, wait, () => clock)).rejects.toThrow('offline')
    expect(calls).toBe(3)
    expect(clock).toBe(5100)
})

test('stops retrying as soon as the server accepts a save', async () => {
    let calls = 0
    let clock = 0
    const result = await saveWithRetries(async () => { if (++calls < 2) throw new Error('offline'); return 'saved' }, async ms => { clock += ms }, () => clock)
    expect(result).toBe('saved')
    expect(calls).toBe(2)
    expect(clock).toBe(1700)
})
