import 'server-only'
import config from '@/config'
import { readStudioAssetJson } from './studioGameAssets.server'
import { mergeStudioBuildings } from './studioBuildings'
import { hiddenBuildingIds } from './studioBuildingsCache'
import type { StudioBuilding } from './studioBuildingTypes'

export async function loadStudioBuildingsServer(): Promise<StudioBuilding[]> {
    const catalog = await readStudioAssetJson<{ buildings: StudioBuilding[] }>('buildings/catalog.json')
    const entries = catalog.buildings.filter(entry => !hiddenBuildingIds.has(entry.id))
    try {
        const response = await fetch(`${config.url.api}/studio/buildings`, {
            cache: 'no-store',
            signal: AbortSignal.timeout(10000),
        })
        if (!response.ok) return entries
        const body: { buildings: { id: string; data: Partial<StudioBuilding> }[] } = await response.json()
        return mergeStudioBuildings(entries, body.buildings)
    } catch {
        return entries
    }
}
