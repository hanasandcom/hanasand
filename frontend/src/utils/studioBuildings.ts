import config from '@/config'
import fallback from '../../public/buildings/catalog.json'

export type BuildingLevelData = { xpReward?: number, artwork?: string, hitpoints?: number, attackDamage?: number, attackRange?: number, attackCooldownSeconds?: number, splashRadius?: number, attackStyle?: 'single' | 'splash' | 'none', attackTargets?: 'ground' | 'air' | 'both' | 'none', production?: string, productionRate?: number, productionPeriodSeconds?: number, capacity?: number, resource?: string, upgradeCost?: string, upgradeCostResources?: Record<string, number>, upgradeCostOptions?: Array<Record<string, number>>, upgradeTime?: string, wagonTrip?: { durationSeconds: number, slots: number, wood: number, wheat: number, gold: number } }
export type StudioBuilding = { id: string, name: string, buildingType?: 'town' | 'defense' | 'resource' | 'decoration', unlockCastleLevel?: number, mesh: string, triangles: number, materials: string[], features: string[], bounds: { min: number[], max: number[] }, variants?: { level: number, mesh: string, triangles: number, fallback_mesh?: string }[], levels?: Record<string, BuildingLevelData> }

const hiddenBuildingIds = new Set(['launcher', 'wheat-field'])

const localBrowser = () => typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')

export function studioAssetUrl(path: string): string {
    return path
}

export function mergeStudioBuildings(entries: StudioBuilding[], rows: { id: string, data: Partial<StudioBuilding> }[]): StudioBuilding[] {
    const merged = new Map(entries.filter(entry => !hiddenBuildingIds.has(entry.id)).map(entry => [entry.id, entry]))
    for (const row of rows) {
        if (!row || hiddenBuildingIds.has(row.id) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.id) || !row.data || typeof row.data !== 'object') continue
        const previous = merged.get(row.id)
        const defaults = { id: row.id, name: row.id, mesh: '', triangles: 0, materials: [], features: [], bounds: { min: [0, 0, 0], max: [0, 0, 0] } }
        const levels = previous?.levels || row.data.levels ? { ...previous?.levels } : undefined
        if (levels && row.data.levels) for (const [level, data] of Object.entries(row.data.levels)) levels[level] = { ...levels[level], ...data }
        merged.set(row.id, { ...defaults, ...previous, ...row.data, levels, id: row.id })
    }
    return [...merged.values()]
}

export const bundledStudioBuildings: StudioBuilding[] = fallback.buildings.filter(entry => !hiddenBuildingIds.has(entry.id))

type GameBuildingStats = { id: string, buildingType: StudioBuilding['buildingType'], unlockCastleLevel: number, levels: Record<string, BuildingLevelData> }

export function mergeGameBuildingStats(entries: StudioBuilding[], stats: GameBuildingStats[]): StudioBuilding[] {
    const byId = new Map(stats.map(item => [item.id, item]))
    return entries.map(entry => {
        const shared = byId.get(entry.id)
        const levels = Object.fromEntries(Object.entries(entry.levels ?? {}).map(([level, data]) => [level, { artwork: data.artwork }]))
        for (const [level, data] of Object.entries(shared?.levels ?? {})) levels[level] = { ...levels[level], ...data, artwork: levels[level]?.artwork }
        return { ...entry, buildingType: shared?.buildingType ?? entry.buildingType, unlockCastleLevel: shared?.unlockCastleLevel, levels }
    })
}

export async function loadStudioBuildings(): Promise<StudioBuilding[]> {
    const entries = bundledStudioBuildings
    try {
        const [response, statsResponse] = await Promise.all([
            fetch(localBrowser() ? '/api/studio/buildings' : `${config.url.api}/studio/buildings`, { cache: 'no-store', signal: AbortSignal.timeout(10000) }),
            fetch('/api/game-building-stats', { cache: 'no-store', signal: AbortSignal.timeout(10000) }).catch(() => null),
        ])
        if (!response.ok) {
            if (typeof window !== 'undefined') throw new Error('Buildings catalog could not be loaded.')
            return entries
        }
        const body: { buildings: { id: string, data: Partial<StudioBuilding> }[] } = await response.json()
        const stats: GameBuildingStats[] = statsResponse?.ok ? await statsResponse.json() : []
        return mergeGameBuildingStats(mergeStudioBuildings(entries, body.buildings), stats)
    } catch (error) {
        if (typeof window !== 'undefined') throw error
        return entries
    }
}
