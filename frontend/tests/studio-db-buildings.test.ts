import { expect, test } from 'bun:test'
import { mergeGameBuildingStats, mergeStudioBuildings, type StudioBuilding } from '../src/utils/studioBuildings'
import { modelPath } from '../src/app/studio/buildingPreview'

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

test('database models and bundled models use their correct URLs', () => {
    expect(modelPath('buildings', 'clan-castle-l1.json')).toBe('/buildings/clan-castle-l1.json')
    expect(modelPath('buildings', '/api/studio/building-assets/asset.glb')).toEndWith('/api/studio/building-assets/asset.glb')
})

test('removed buildings stay hidden even if the database returns them', () => {
    const building: StudioBuilding = { id: 'launcher', name: 'Signal launcher', mesh: 'launcher.json', triangles: 1, materials: [], features: [], bounds: { min: [], max: [] } }
    const entries = mergeStudioBuildings([building], [
        { id: 'wheat-field', data: { name: 'Wheat field' } },
        { id: 'farm', data: { name: 'Farm' } },
    ])
    expect(entries.map(entry => entry.id)).toEqual(['farm'])
})

test('per-level database fields merge with bundled production and other levels', () => {
    const farm: StudioBuilding = { id: 'farm', name: 'Farm', mesh: '', triangles: 0, materials: [], features: [], bounds: { min: [], max: [] }, levels: { '1': { resource: 'food', productionRate: 1, capacity: 20 }, '2': { resource: 'food', productionRate: 2, capacity: 40 } } }
    const [merged] = mergeStudioBuildings([farm], [{ id: 'farm', data: { levels: { '1': { artwork: '/farm.webp', capacity: 25 } } } }])
    expect(merged.levels?.['1']).toEqual({ resource: 'food', productionRate: 1, capacity: 25, artwork: '/farm.webp' })
    expect(merged.levels?.['2']?.productionRate).toBe(2)
    expect(farm.levels?.['1'].capacity).toBe(20)
})


test('game stats replace legacy website stats while preserving artwork', () => {
    const building: StudioBuilding = { id: 'farm', name: 'Farm', mesh: '', triangles: 0, materials: [], features: [], bounds: { min: [], max: [] }, levels: { '1': { artwork: '/farm.webp', hitpoints: 1, production: 'old' } } }
    const [result] = mergeGameBuildingStats([building], [{ id: 'farm', buildingType: 'resource', unlockCastleLevel: 1, levels: { '1': { hitpoints: 350, resource: 'food', productionRate: 5, capacity: 300 } } }])
    expect(result.levels?.['1']).toEqual({ artwork: '/farm.webp', hitpoints: 350, resource: 'food', productionRate: 5, capacity: 300 })
    expect(result.buildingType).toBe('resource')
    expect(mergeGameBuildingStats([building], [])[0].levels?.['1']).toEqual({ artwork: '/farm.webp' })
})
