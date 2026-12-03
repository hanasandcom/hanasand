import { expect, test } from 'bun:test'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

test('every original artwork has an optimized WebP preview', () => {
    const dir = join(import.meta.dir, '../public/buildings/reference-sprites')
    const originals = readdirSync(dir).filter(name => name.endsWith('.png'))
    expect(originals.length).toBeGreaterThan(0)
    for (const original of originals) {
        const optimized = join(dir, original.replace(/\.png$/, '.webp'))
        const header = readFileSync(optimized).subarray(0, 12)
        expect(header.toString('ascii', 0, 4)).toBe('RIFF')
        expect(header.toString('ascii', 8, 12)).toBe('WEBP')
        expect(statSync(optimized).size).toBeLessThan(statSync(join(dir, original)).size)
    }
})
