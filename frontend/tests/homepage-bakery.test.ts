import { expect, test } from 'bun:test'
import { scenes, sequences } from '../src/app/homepageScenes'

test('bakery appears on the port-ready frame and stays up through curl and the answer', () => {
    const index = scenes.findIndex(scene => scene.label === 'Bakery')
    const ready = scenes[index].rows.findIndex(([, result]) => result === 'Service online on port 3000')
    expect(ready).toBeGreaterThanOrEqual(0)
    const frames = sequences[index]
    const start = frames.findIndex(frame => frame.done === ready + 1)
    expect(start).toBeGreaterThan(0)
    expect(frames.slice(0, start).every(frame => !frame.preview)).toBe(true)
    expect(frames.slice(start).every(frame => frame.preview)).toBe(true)
})
