import { expect, test } from 'bun:test'
import { watchConsoleIdle } from '../src/utils/vms/consoleIdle'

for (const focused of [true, false]) {
    test(`console expires after ${focused ? 4 : 2} hours and stays paused until reset`, () => {
        const controller = new AbortController()
        const original = Date.now
        const win = globalThis.window
        const doc = globalThis.document
        let now = 0
        let expired = 0
        try {
            Object.assign(globalThis, {
                window: new EventTarget(),
                document: Object.assign(new EventTarget(), { hidden: !focused, hasFocus: () => focused }),
            })
            Date.now = () => now
            const idle = watchConsoleIdle(controller.signal, () => expired++)
            now = (focused ? 4 : 2) * 3600000 - 1
            expect(idle.check()).toBe(true)
            now++
            expect(idle.check()).toBe(false)
            expect(idle.check()).toBe(false)
            expect(expired).toBe(1)
            idle.reset()
            expect(idle.check()).toBe(true)
            controller.abort()
            expect(idle.check()).toBe(false)
        } finally {
            controller.abort()
            Date.now = original
            Object.assign(globalThis, { window: win, document: doc })
        }
    })
}
