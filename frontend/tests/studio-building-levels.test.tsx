import { expect, mock, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

mock.module('server-only', () => ({}))
const { LevelSelector, selectedModel } = await import('../src/app/studio/buildingPreview')

const variants = [
    { level: 1, mesh: 'ruins.json', triangles: 100 },
    { level: 2, mesh: 'repaired.json', triangles: 200 },
    { level: 3, mesh: 'upgraded.json', triangles: 300 },
]
const entry = { id: 'keep', name: 'Castle', mesh: 'ruins.json', triangles: 100, variants, materials: [], features: [], bounds: { min: [], max: [] } }

test('each level selects its own model and legacy entries retain their model', () => {
    expect(selectedModel(entry, 2)).toEqual(variants[1])
    expect(selectedModel(entry, 3)).toEqual(variants[2])
    expect(selectedModel(entry, 99)).toEqual(variants[0])
    const legacy = { ...entry, variants: undefined }
    expect(selectedModel(legacy, 1)).toBe(legacy)
})

test('level controls show state, triangle count, and selected level', () => {
    const html = renderToStaticMarkup(<LevelSelector variants={variants} level={2} onSelect={() => {}} />)
    expect(html).toContain('Ruins')
    expect(html).toContain('Repaired')
    expect(html).toContain('Upgraded')
    expect(html).toContain('200 triangles')
    expect(html).toContain('aria-pressed="true"')
})
