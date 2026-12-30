import { createHash } from 'node:crypto'
import { decode } from 'jpeg-js'

// Match the browser worker's 16:9 viewport. Average tiles to suppress compression
// noise and text antialiasing, retaining only this small private baseline.
const columns = 32
const rows = 18
const tiles = columns * rows
const prefix = 'v1:'

function fingerprint(screenshot: Uint8Array) {
    if (!screenshot.length || screenshot.length > 8 * 1024 * 1024) throw new Error('Invalid screenshot size.')
    const { width, height, data } = decode(screenshot, {
        useTArray: true, formatAsRGBA: false, tolerantDecoding: false,
        maxResolutionInMP: 4, maxMemoryUsageInMB: 128,
    })
    if (width < columns || height < rows) throw new Error('Screenshot is too small.')
    const samples = Buffer.alloc(tiles * 3)
    for (let row = 0; row < rows; row++) {
        const top = Math.floor(height * row / rows)
        const bottom = Math.floor(height * (row + 1) / rows)
        for (let col = 0; col < columns; col++) {
            const left = Math.floor(width * col / columns)
            const right = Math.floor(width * (col + 1) / columns)
            let red = 0, green = 0, blue = 0
            for (let y = top; y < bottom; y++) {
                let index = (y * width + left) * 3
                for (let x = left; x < right; x++) {
                    red += data[index++]
                    green += data[index++]
                    blue += data[index++]
                }
            }
            const size = (right - left) * (bottom - top)
            const offset = (row * columns + col) * 3
            samples[offset] = Math.round(red / size)
            samples[offset + 1] = Math.round(green / size)
            samples[offset + 2] = Math.round(blue / size)
        }
    }
    return samples
}

export function compareVisual(target: string, screenshot: Uint8Array, prior: unknown) {
    const label = 'Visual fingerprint ' + createHash('sha256').update(target).digest('hex')
    const current = fingerprint(screenshot)
    const artifacts = [{ type: 'log' as const, label, text: prefix + current.toString('base64') }]
    const saved = Array.isArray(prior) ? prior.find(item => item?.label === label)?.text : undefined
    if (typeof saved !== 'string' || saved.length !== artifacts[0].text.length || !saved.startsWith(prefix)
        || !/^[a-zA-Z0-9+/]+$/.test(saved.slice(prefix.length))) {
        return { message: 'Visual baseline saved', warning: false, artifacts }
    }
    const previous = Buffer.from(saved.slice(prefix.length), 'base64')
    let changed = 0
    for (let i = 0; i < current.length; i += 3) {
        if (Math.max(Math.abs(current[i] - previous[i]), Math.abs(current[i + 1] - previous[i + 1]),
            Math.abs(current[i + 2] - previous[i + 2])) >= 36) changed++
    }
    // Small clocks, badges and rotating counters should not trigger notifications.
    const warning = changed / tiles >= 0.03
    const message = changed ? `Visual change · ${(100 * changed / tiles).toFixed(1)}% of tiles` : 'No visual change'
    return { message, warning, artifacts }
}
