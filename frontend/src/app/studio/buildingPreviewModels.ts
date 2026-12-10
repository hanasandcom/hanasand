import { studioAssetUrl, type BuildingLevelData } from '@/utils/studioBuildings'
import { type BuildingType } from './buildingSort'
import thumbnailManifest from '../../../public/buildings/thumbnails/manifest.json'
export type Variant = { level: number; mesh: string; triangles: number; fallback_mesh?: string }
export type StructureEconomy = {
    hitpoints: number
    production_per_hour: Record<string, number>
    loot_per_victory: Record<string, number>
    level_scaling: Record<string, string>
    loot_note: string
}
export type Entry = {
    id: string
    name: string
    buildingType?: BuildingType
    unlockCastleLevel?: number
    mesh: string
    triangles: number
    variants?: Variant[]
    model_status?: string
    materials: string[]
    features: string[]
    biome?: string
    spawn_biomes?: string[]
    rarity?: 'Common' | 'Rare' | 'Epic' | 'Mythic' | 'Legendary'
    max_level?: number
    mega_structure?: boolean
    economy?: StructureEconomy
    enemy_roster?: string[]
    enemy_roster_size?: number
    encounter_roles?: Record<string, string | undefined>
    army_composition?: { character_id: string; count: number }[]
    artwork?: string
    thumbnail?: string
    textureMaps?: string[]
    combat?: {
        hitpoints: number | null
        damage_per_round: number | null
        damage_type: 'single' | 'splash' | null
    }
    material_area_m2?: Record<string, number>
    joint_count?: number
    bounds: { min: number[]; max: number[] }
    levels?: Record<string, BuildingLevelData>
}
export type Catalog = 'buildings' | 'characters' | 'structures'
export const referenceIds: Record<string, string> = {
    'air-defense': 'airdefense',
    'archer-tower': 'archertower',
    barracks: 'barracks',
    boat: 'boat',
    'main-castle': 'castle',
    'clan-castle': 'clancastle',
    farm: 'farm',
    firemites: 'firemites',
    'gold-mine': 'goldmine',
    'hidden-tesla': 'hiddentesla',
    inferno: 'inferno',
    lumberyard: 'lumbermill',
    marketplace: 'marketplace',
    'scout-tower': 'scouttower',
    townhouse: 'townhouse',
    wall: 'wall',
    'wizard-tower': 'wizardtower',
    'x-bow': 'xbow',
}
export const levelLabel = (level: number) => (level === 0 ? 'Ruins' : `Level ${level}`)
export const selectedModel = (entry: Entry, level: number) =>
    entry.variants
        ? entry.variants.find(variant => variant.level === level)
        : level === 1 && entry.mesh
            ? entry
            : undefined
export const modelPath = (catalog: Catalog, mesh: string) =>
    mesh.startsWith('/api/studio/building-assets/')
        ? studioAssetUrl(mesh)
        : `/${catalog === 'structures' ? 'enemy-structures' : catalog}/${mesh}`
export const catalogLabels = (catalog: Catalog) => ({
    singular:
        catalog === 'characters'
            ? 'character'
            : catalog === 'structures'
                ? 'structure'
                : 'building',
    title:
        catalog === 'characters'
            ? 'Characters'
            : catalog === 'structures'
                ? 'Structures'
                : 'Buildings',
})
const thumbnails: Record<string, string> = thumbnailManifest
export function buildingThumbnail(entry: Entry): string | undefined {
    const artwork = entry.levels?.['10']?.artwork ?? entry.levels?.['1']?.artwork
    if (!artwork) return undefined
    const cached = thumbnails[artwork]
    if (cached) return cached
    const id = artwork.match(
        /^\/api\/studio\/building-assets\/([0-9a-f-]+\.(?:png|webp|jpg))$/i,
    )?.[1]
    return id ? `/api/studio/building-thumbnails/${id}` : undefined
}
