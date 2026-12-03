import { expect, test } from 'bun:test'
import { mergeStudioBuildings, type StudioBuilding } from '../src/utils/studioBuildings'

test('database records update existing levels and introduce buildings without changing the fallback', () => {
    const old: StudioBuilding = { id: 'castle', name: 'Castle', mesh: 'castle.glb', triangles: 1, materials: [], features: [], bounds: { min: [0, 0, 0], max: [1, 1, 1] } }
    const result = mergeStudioBuildings([old], [
        { id: 'castle', data: { levels: { '1': { hitpoints: 250, artwork: '/api/studio/building-assets/abc.webp' } } } },
        { id: 'new-tower', data: { name: 'New tower', levels: { '1': { upgradeTime: '1 hour' } } } },
    ])
    expect(result[0].mesh).toBe('castle.glb')
    expect(result[0].levels?.['1'].hitpoints).toBe(250)
    expect(result[1].name).toBe('New tower')
    expect(old.levels).toBeUndefined()
})
