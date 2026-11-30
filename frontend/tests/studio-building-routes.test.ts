import { expect, test } from 'bun:test'
import buildingCatalog from '../public/buildings/catalog.json'
import { buildingPath } from '../src/utils/buildingPath'

test('every building has a unique readable Studio URL', () => {
    const paths = buildingCatalog.buildings.map(building => buildingPath(building.name))
    expect(paths).toContain('/studio/buildings/small-house')
    expect(new Set(paths).size).toBe(paths.length)
})
