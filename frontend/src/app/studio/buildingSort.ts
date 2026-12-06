export type BuildingType = 'town' | 'defense' | 'resource' | 'decoration'
export type BuildingSort = 'alphabetical' | 'castle' | 'type'
type SortableBuilding = { id: string, name: string, buildingType?: BuildingType, unlockCastleLevel?: number }

const typeOrder = ['town', 'defense', 'resource', 'decoration', 'other'] as const
const typeNames = { town: 'Town', defense: 'Defense', resource: 'Resource', decoration: 'Decorations', other: 'Other' }

export function groupBuildings<T extends SortableBuilding>(entries: T[], sort: BuildingSort): { label: string, entries: T[] }[] {
    const alphabetical = [...entries].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) || a.id.localeCompare(b.id))
    if (sort === 'alphabetical') return [{ label: '', entries: alphabetical }]
    const groups = new Map<string, T[]>()
    for (const entry of alphabetical) {
        const type = entry.buildingType && typeOrder.includes(entry.buildingType) ? entry.buildingType : 'other'
        const level = entry.unlockCastleLevel
        const key = sort === 'type' ? type : typeof level === 'number' && Number.isSafeInteger(level) && level > 0 ? String(level) : 'unknown'
        const group = groups.get(key) ?? []
        group.push(entry); groups.set(key, group)
    }
    const keys = [...groups.keys()].sort((a, b) => sort === 'type'
        ? typeOrder.indexOf(a as typeof typeOrder[number]) - typeOrder.indexOf(b as typeof typeOrder[number])
        : a === 'unknown' ? 1 : b === 'unknown' ? -1 : Number(a) - Number(b))
    return keys.map(key => ({ label: sort === 'type' ? typeNames[key as keyof typeof typeNames] : key === 'unknown' ? 'Unlock level unspecified' : `Castle level ${key}`, entries: groups.get(key)! }))
}
