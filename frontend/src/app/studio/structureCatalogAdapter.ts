import type { Entry } from './buildingPreviewModels'

export type StructureCatalogItem = {
    slug: string
    name: string
    mesh: string
    triangles: number
    materials?: string[]
    biome?: string
    spawn_biomes?: string[]
    rarity?: string
    max_level?: number
    mega_structure?: boolean
    economy?: Entry['economy']
    role?: string
    concept?: string
    preview?: string
    preview_webp?: string
    texture_maps?: string[]
}

export function mapStructureItem(item: StructureCatalogItem): Entry {
    const rarities = ['Common', 'Rare', 'Epic', 'Mythic', 'Legendary']
    const rarity = rarities.includes(item.rarity ?? '') ? item.rarity as Entry['rarity'] : 'Rare'
    return {
        id: item.slug,
        name: item.name,
        mesh: item.mesh,
        triangles: item.triangles,
        materials: item.materials ?? [],
        features: [item.biome, item.role].filter((value): value is string => !!value),
        biome: item.biome,
        spawn_biomes: item.spawn_biomes ?? (item.biome ? [item.biome] : []),
        rarity,
        max_level: item.max_level ?? 10,
        mega_structure: item.mega_structure ?? false,
        economy: item.economy,
        artwork: item.concept,
        thumbnail: item.preview_webp ?? item.preview,
        textureMaps: item.texture_maps,
        variants: Array.from({ length: item.max_level ?? 10 }, (_, index) => ({
            level: index + 1,
            mesh: item.mesh,
            triangles: item.triangles,
        })),
        bounds: { min: [-8, 0, -8], max: [8, 12, 8] },
    }
}
