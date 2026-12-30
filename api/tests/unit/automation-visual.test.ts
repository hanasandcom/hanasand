import { expect, test } from 'bun:test'
import { encode } from 'jpeg-js'
import { compareVisual } from '../../src/utils/automationVisual.ts'
import { runArtifacts, toAutomationRun } from '../../src/utils/automationRunArtifacts.ts'
import type { AutomationRunRow } from '../../src/utils/automationTypes.ts'

const target = 'https://example.org/'
function screenshot(redColumns: number, quality = 68) {
    const width = 320, height = 180
    const data = Buffer.alloc(width * height * 4, 255)
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < redColumns; x++) {
            const start = (y * width + x) * 4
            data[start + 1] = data[start + 2] = 0
        }
    }
    return encode({ width, height, data }, quality).data
}

test('tracks rendered changes across persisted automation runs and suppresses repeats', () => {
    const initial = compareVisual(target, screenshot(0), null)
    expect(initial.message).toBe('Visual baseline saved')
    expect(initial.warning).toBe(false)
    const stored = JSON.parse(JSON.stringify(runArtifacts(initial.message, initial.artifacts)))
    expect(JSON.stringify(stored)).not.toContain(target)
    const changed = compareVisual(target, screenshot(160), stored)
    expect(changed.warning).toBe(true)
    expect(changed.message).toContain('50.0%')
    const next = compareVisual(target, screenshot(160, 55), changed.artifacts)
    expect(next.warning).toBe(false)
    expect(next.message).toBe('No visual change')
    expect(toAutomationRun({ artifacts: stored } as AutomationRunRow).logs).toEqual([initial.message])
})

test('ignores tiny counters and resets on target changes or corrupt baselines', () => {
    const baseline = compareVisual(target, screenshot(0), null)
    expect(compareVisual(target, screenshot(1), baseline.artifacts).warning).toBe(false)
    expect(compareVisual(target + 'other', screenshot(160), baseline.artifacts).message).toBe(baseline.message)
    expect(compareVisual(target, screenshot(160), [{ ...baseline.artifacts[0], text: 'v1:bad' }]).message).toBe(baseline.message)
})

test('rejects missing, broken and oversized screenshots before storing a baseline', () => {
    for (const data of [new Uint8Array(), new Uint8Array([1,2,3]), new Uint8Array(8 * 1024 * 1024 + 1)]) {
        expect(() => compareVisual(target, data, undefined)).toThrow()
    }
})

test('learns moving regions without dropping evidence or hiding new and large changes', () => {
    const base = compareVisual(target, screenshot(0), null).artifacts
    const banner = compareVisual(target, screenshot(40), base).artifacts
    const rotating = compareVisual(target, screenshot(40), base, [banner, base])
    expect(rotating.warning).toBe(false)
    expect(rotating.message).toContain('12.5% of tiles · 72 recurring tiles')
    expect(compareVisual(target, screenshot(80), base, [banner, base]).warning).toBe(true)
    const large = compareVisual(target, screenshot(160), base).artifacts
    expect(compareVisual(target, screenshot(160), base, [large, base]).warning).toBe(true)
    expect(compareVisual(target, screenshot(40), base, [banner, null, base]).warning).toBe(true)
})
