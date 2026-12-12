import {
    CLIENT_ALLOWED_REQUESTS,
    CLIENT_REQUEST_WINDOW_MS,
    CACHE_TTL_MS,
    hiddenBuildingIds,
    readClientCache,
    writeClientCache,
} from './studioBuildingsCache'
import type { BuildingLevelData, StudioBuilding } from './studioBuildingTypes'
export type { BuildingLevelData, StudioBuilding } from './studioBuildingTypes'
export { getCachedStudioBuildings } from './studioBuildingsCache'

export function studioAssetUrl(path: string): string {
    return path
}

export function mergeStudioBuildings(
    entries: StudioBuilding[],
    rows: { id: string; data: Partial<StudioBuilding> }[],
): StudioBuilding[] {
    const merged = new Map(
        entries.filter(entry => !hiddenBuildingIds.has(entry.id)).map(entry => [entry.id, entry]),
    )
    for (const row of rows) {
        if (
            !row ||
            hiddenBuildingIds.has(row.id) ||
            !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(row.id) ||
            !row.data ||
            typeof row.data !== 'object'
        )
            continue
        const previous = merged.get(row.id)
        const defaults = {
            id: row.id,
            name: row.id,
            mesh: '',
            triangles: 0,
            materials: [],
            features: [],
            bounds: { min: [0, 0, 0], max: [0, 0, 0] },
        }
        const levels = previous?.levels || row.data.levels ? { ...previous?.levels } : undefined
        if (levels && row.data.levels)
            for (const [level, data] of Object.entries(row.data.levels))
                levels[level] = { ...levels[level], ...data }
        merged.set(row.id, { ...defaults, ...previous, ...row.data, levels, id: row.id })
    }
    return [...merged.values()]
}

type GameBuildingStats = {
    id: string
    buildingType: StudioBuilding['buildingType']
    unlockCastleLevel: number
    levels: Record<string, BuildingLevelData>
}

export function mergeGameBuildingStats(
    entries: StudioBuilding[],
    stats: GameBuildingStats[],
): StudioBuilding[] {
    const byId = new Map(stats.map(item => [item.id, item]))
    return entries.map(entry => {
        const shared = byId.get(entry.id)
        const levels = Object.fromEntries(
            Object.entries(entry.levels ?? {}).map(([level, data]) => [
                level,
                { artwork: data.artwork },
            ]),
        )
        for (const [level, data] of Object.entries(shared?.levels ?? {}))
            levels[level] = { ...levels[level], ...data, artwork: levels[level]?.artwork }
        return {
            ...entry,
            buildingType: shared?.buildingType ?? entry.buildingType,
            unlockCastleLevel: shared?.unlockCastleLevel,
            levels,
        }
    })
}

async function fetchStudioBuildings(): Promise<StudioBuilding[]> {
    const [catalogResponse, response, statsResponse] = await Promise.all([
        fetch('/buildings/catalog.json', {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
        }),
        fetch('/api/studio/buildings', {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
        }),
        fetch('/api/game-building-stats', {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
        }).catch(() => null),
    ])
    if (!catalogResponse.ok) throw new Error('Mounted buildings catalog could not be loaded.')
    const catalog = await catalogResponse.json() as { buildings: StudioBuilding[] }
    const entries = catalog.buildings.filter(entry => !hiddenBuildingIds.has(entry.id))
    if (!response.ok) return entries
    const body: { buildings: { id: string; data: Partial<StudioBuilding> }[] } = await response.json()
    const stats: GameBuildingStats[] = statsResponse?.ok ? await statsResponse.json() : []
    return mergeGameBuildingStats(mergeStudioBuildings(entries, body.buildings), stats)
}

export async function loadStudioBuildings(): Promise<StudioBuilding[]> {
    if (typeof window === 'undefined') throw new Error('Use the server Studio catalog loader during server rendering.')
    const now = Date.now()
    const previous = readClientCache()
    const sameWindow = previous && now - previous.windowStartedAt < CLIENT_REQUEST_WINDOW_MS
    const windowStartedAt = sameWindow ? previous.windowStartedAt : now
    const requestsInWindow = sameWindow ? previous.requestsInWindow : 0
    if (
        previous?.entries.length &&
        requestsInWindow >= CLIENT_ALLOWED_REQUESTS &&
        now - previous.fetchedAt < CACHE_TTL_MS
    )
        return previous.entries
    writeClientCache({
        entries: previous?.entries ?? [],
        fetchedAt: previous?.fetchedAt ?? 0,
        windowStartedAt,
        requestsInWindow: requestsInWindow + 1,
    })
    try {
        const entries = await fetchStudioBuildings()
        writeClientCache({
            entries,
            fetchedAt: Date.now(),
            windowStartedAt,
            requestsInWindow: requestsInWindow + 1,
        })
        return entries
    } catch (error) {
        if (previous?.entries.length) return previous.entries
        throw error
    }
}
