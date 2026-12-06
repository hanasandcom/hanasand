import { describe, expect, test } from 'bun:test'
import { groupBuildings } from '../src/app/studio/buildingSort'

const buildings = [
    { id: 'gold-mine', name: 'Gold mine', buildingType: 'resource' as const },
    { id: 'main-castle', name: 'Main castle', buildingType: 'town' as const, unlockCastleLevel: 2 },
    { id: 'archer-tower', name: 'Archer tower', buildingType: 'defense' as const, unlockCastleLevel: 1 },
    { id: 'new-building', name: 'Unknown' },
]

describe('building sorting', () => {
    test('sorts alphabetically without changing the original catalog', () => {
        expect(groupBuildings(buildings, 'alphabetical')[0].entries.map(entry => entry.name)).toEqual(['Archer tower', 'Gold mine', 'Main castle', 'Unknown'])
        expect(buildings[0].name).toBe('Gold mine')
    })
    test('groups buildings by type', () => {
        const groups = groupBuildings(buildings, 'type')
        expect(groups.map(group => group.label)).toEqual(['Town', 'Defense', 'Resource', 'Other'])
        expect(groups.map(group => group.entries[0].name)).toEqual(['Main castle', 'Archer tower', 'Gold mine', 'Unknown'])
    })
    test('sorts known castle unlock levels numerically and leaves unspecified levels last', () => {
        const groups = groupBuildings([...buildings, { id: 'later', name: 'Later', unlockCastleLevel: 10 }], 'castle')
        expect(groups.map(group => group.label)).toEqual(['Castle level 1', 'Castle level 2', 'Castle level 10', 'Unlock level unspecified'])
        expect(groups[3].entries.map(entry => entry.name)).toEqual(['Gold mine', 'Unknown'])
    })
    test('groups decorations separately', () => {
        expect(groupBuildings([{ id: 'small-tree', name: 'Small tree', buildingType: 'decoration' }], 'type')[0].label).toBe('Decorations')
    })
    test('uses explicit type metadata when available', () => {
        expect(groupBuildings([{ id: 'new-building', name: 'New', buildingType: 'resource' }], 'type')[0].label).toBe('Resource')
    })
})
