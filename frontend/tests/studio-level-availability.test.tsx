import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { LevelSelector, selectedModel } from '../src/app/studio/buildingPreview'

const variants = Array.from({ length: 11 }, (_, level) => ({ level, mesh: `${level}.glb`, triangles: 10 }))
const render = (level: number) => renderToStaticMarkup(<LevelSelector variants={variants} level={level} onSelect={() => {}} />)

test('renders all levels in a scrollable list with the selected level marked', () => {
    const middle = render(5)
    expect(middle).toContain('overflow-y-auto')
    expect(middle).toContain('[scrollbar-width:none]')
    expect((middle.match(/<button/g) ?? []).length).toBe(11)
    expect(middle).toContain('aria-label="Level 5" aria-pressed="true"')
    expect(render(0)).toContain('aria-label="Ruins" aria-pressed="true"')
    expect(render(10)).toContain('aria-label="Level 10" aria-pressed="true"')
})

test('preserves unavailable levels and exact model selection', () => {
    const variant = { level: 2, mesh: 'repaired.glb', triangles: 10 }
    const entry = { id: 'boat', name: 'Boat', mesh: 'legacy.json', triangles: 3, variants: [variant], materials: [], features: [], bounds: { min: [], max: [] } }
    expect(selectedModel(entry, 1)).toBeUndefined()
    expect(selectedModel(entry, 2)).toEqual(variant)
    const html = renderToStaticMarkup(<LevelSelector variants={[variant]} level={2} onSelect={() => {}} />)
    expect(html).toContain('Level 1 unavailable')
    expect((html.match(/disabled=""/g) ?? []).length).toBe(9)
})
