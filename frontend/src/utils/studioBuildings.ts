import config from '@/config'
import fallback from '../../public/buildings/catalog.json'

export type BuildingLevelData = { artwork?: string, hitpoints?: number, production?: string, upgradeCost?: string, upgradeTime?: string }
export type StudioBuilding = { id: string, name: string, mesh: string, triangles: number, materials: string[], features: string[], bounds: { min: number[], max: number[] }, variants?: { level: number, mesh: string, triangles: number, fallback_mesh?: string }[], levels?: Record<string, BuildingLevelData> }

export function studioAssetUrl(path: string): string {
    return path.startsWith('/api/studio/building-assets/') ? `${config.url.api}${path.slice(4)}` : path
}

export function mergeStudioBuildings(entries: StudioBuilding[], rows: { id: string, data: Partial<StudioBuilding> }[]): StudioBuilding[] {
    const merged = new Map(entries.map(entry => [entry.id, entry]))
    for (const row of rows) {
        if (!row || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.id) || !row.data || typeof row.data !== 'object') continue
        const previous = merged.get(row.id)
        const defaults = { id: row.id, name: row.id, mesh: '', triangles: 0, materials: [], features: [], bounds: { min: [0, 0, 0], max: [0, 0, 0] } }
        merged.set(row.id, { ...defaults, ...previous, ...row.data, id: row.id })
    }
    return [...merged.values()]
}

export const bundledStudioBuildings: StudioBuilding[] = fallback.buildings

export async function loadStudioBuildings(): Promise<StudioBuilding[]> {
    const entries = bundledStudioBuildings
    try {
        const response = await fetch(`${config.url.api}/studio/buildings`, { cache: 'no-store', signal: AbortSignal.timeout(10000) })
        if (!response.ok) return entries
        const body: { buildings: { id: string, data: Partial<StudioBuilding> }[] } = await response.json()
        return mergeStudioBuildings(entries, body.buildings)
    } catch { return entries }
}
