import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { LevelSelector, selectedModel } from '../src/app/studio/buildingPreview'

test('shows missing levels as unavailable and selects an existing variant', () => {
    const variant = { level: 2, mesh: 'repaired.glb', triangles: 10 }
    const entry = { id: 'boat', name: 'Boat', mesh: 'legacy.json', triangles: 3, variants: [variant], materials: [], features: [], bounds: { min: [], max: [] } }
    expect(selectedModel(entry, 1)).toBeUndefined()
    expect(selectedModel(entry, 2)).toEqual(variant)
    const html = renderToStaticMarkup(<LevelSelector variants={[variant]} level={2} onSelect={() => {}} />)
    expect(html).toContain('Level 1 unavailable')
    expect(html).toContain('aria-label="Level 2" aria-pressed="true"')
    expect(html).toContain('Level 3 unavailable')
    expect(html).toContain('Level 10 unavailable')
    expect((html.match(/disabled=""/g) ?? []).length).toBe(9)
    const artwork = renderToStaticMarkup(<LevelSelector variants={[variant]} level={1} hasArtwork onSelect={() => {}} />)
    expect((artwork.match(/disabled=""/g) ?? []).length).toBe(0)
    const empty = renderToStaticMarkup(<LevelSelector variants={[]} level={0} onSelect={() => {}} />)
    expect((empty.match(/disabled=""/g) ?? []).length).toBe(10)
    const future = renderToStaticMarkup(<LevelSelector variants={[{ ...variant, level: 4 }]} level={4} onSelect={() => {}} />)
    expect(future).not.toContain('Level 4 · Level 4')
})
