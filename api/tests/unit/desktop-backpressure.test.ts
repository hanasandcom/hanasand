import { test, expect } from 'bun:test'
import { createDesktopBackpressureRelay, createDesktopInputQueue } from '../../src/utils/vms/desktopBackpressure.ts'

test('pauses the SPICE source while the browser drains and resumes in byte order', async () => {
    let writable = false
    let releaseDrain: ((open: boolean) => void) | undefined
    let pauseCount = 0
    let resumeCount = 0
    const sent: string[] = []
    const relay = createDesktopBackpressureRelay({
        send: frame => {
            if (!writable) return false
            sent.push(frame.toString())
            return true
        },
        sizeOf: frame => frame.length,
        waitForDrain: () => new Promise<boolean>(resolve => { releaseDrain = resolve }),
        isOpen: () => true,
        pause: () => { pauseCount++ },
        resume: () => { resumeCount++ },
    })

    const first = relay.push(Buffer.from('first'))
    const second = relay.push(Buffer.from('second'))
    expect(pauseCount).toBe(1)
    expect(sent).toEqual([])

    writable = true
    releaseDrain?.(true)
    await Promise.all([first, second])

    expect(sent).toEqual(['first', 'second'])
    expect(resumeCount).toBe(1)
    relay.close()
})

test('stops relaying when the browser connection closes under backpressure', async () => {
    let releaseDrain: ((open: boolean) => void) | undefined
    let open = true
    let sent = 0
    const relay = createDesktopBackpressureRelay({
        send: () => { sent++; return false },
        sizeOf: frame => frame.length,
        waitForDrain: () => new Promise<boolean>(resolve => { releaseDrain = resolve }),
        isOpen: () => open,
        pause: () => {},
        resume: () => {},
    })
    const pending = relay.push(Buffer.from('frame'))
    open = false
    releaseDrain?.(false)
    await pending
    await relay.push(Buffer.from('ignored'))
    expect(sent).toBe(1)
})

test('flushes queued display data before the end marker', async () => {
    let writable = false
    let releaseDrain: ((open: boolean) => void) | undefined
    const sent: string[] = []
    const relay = createDesktopBackpressureRelay({
        send: frame => {
            if (!writable) return false
            sent.push(frame)
            return true
        },
        sizeOf: frame => frame.length,
        waitForDrain: () => new Promise<boolean>(resolve => { releaseDrain = resolve }),
        isOpen: () => true,
        pause: () => {},
        resume: () => {},
    })
    const pending = relay.push('frame')
    const ending = relay.end('end')
    writable = true
    releaseDrain?.(true)
    await Promise.all([pending, ending])
    await relay.push('ignored')
    expect(sent).toEqual(['frame', 'end'])
})

test('queues input while a SPICE channel is backpressured and resumes the browser in order', () => {
    let writable = false
    let paused = 0
    let resumed = 0
    const sent: string[] = []
    const input = createDesktopInputQueue({
        write: data => {
            sent.push(data.toString())
            return writable
        },
        pause: () => { paused++ },
        resume: () => { resumed++ },
    })

    input.push(Buffer.from('first'))
    input.push(Buffer.from('second'))
    expect(paused).toBe(1)

    writable = true
    input.drain()
    expect(sent).toEqual(['first', 'second'])
    expect(resumed).toBe(1)
    input.close()
})
