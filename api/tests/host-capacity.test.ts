import { expect, test } from 'bun:test'
import { parseCapacity } from '../src/utils/hostCapacity.ts'

test('capacity separates available memory, idle time and per-device free VRAM', () => {
    const sample = parseCapacity('48 96 2\nXeon Platinum 8260\n1073741824 939524096\n100 20\n200 95\nV100, 32768, 1024, 0\nV100, 32768, 2048, 60')
    expect(sample.sockets).toBe(2)
    expect(sample.cpuModel).toBe('Xeon Platinum 8260')
    expect(sample.cpuIdlePercent).toBe(75)
    expect(sample.availableRamGiB).toBe(896)
    expect(sample.gpus.map(gpu => gpu.freeMiB)).toEqual([1024, 2048])
    expect(() => parseCapacity('unavailable')).toThrow()
})
