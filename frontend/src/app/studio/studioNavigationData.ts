import { readStudioAssetJson } from '@/utils/studioGameAssets.server'
import { makeStudioCatalogItems } from './studioStaticCatalogData'

export const studioCategories = {
    base: ['decorations', 'pets'],
    towns: ['villages', 'buildings', 'pets', 'animals', 'decorations', 'plants'],
    enemies: ['structures', 'characters', 'minions'],
    terrain: ['biomes', 'minerals', 'plants'],
    // Keep the older world routes available while the Studio navigation moves to Terrain.
    world: ['biomes', 'terrain', 'plants', 'animals'],
} as const

export type StudioCatalogItem = {
    slug: string;
    label: string;
    description?: string;
    biome?: string;
    role?: string;
    mesh?: string;
    preview?: string;
    thumbnail?: string;
    concept?: string;
    triangles?: number;
    materials?: string[];
    textureMaps?: string[];
    glbBytes?: number;
    meshCount?: number;
    materialCount?: number;
}

export type StudioVillageAsset = {
    slug: string;
    label: string;
    kind: 'building' | 'resource' | 'structure';
    biome: string[];
    description: string;
    footprint: 'small' | 'medium' | 'large';
    wall: boolean;
    farm: boolean;
    mesh: string;
    preview: string;
    resource?: string;
    form?: string;
    generated?: boolean;
}

export type StudioSettlementAsset = {
    slug: string;
    label: string;
    biome: string;
    size: 'Village' | 'Town' | 'City';
    buildingCount: number;
    level: number;
    acquisition: 'Claimable' | 'Earned';
    wall: boolean;
    farm: boolean;
    preview: string;
    description: string;
    buildingMix: {
        slug: string;
        label: string;
        preview: string;
        count: number;
    }[];
}

type StudioStructure = {
    slug: string;
    name: string;
    description?: string;
    biome?: string;
    role?: string;
    mesh: string;
    preview?: string;
    triangles?: number;
    materials?: string[];
    texture_maps?: string[];
}

type StudioCharacter = {
    id: string;
    name: string;
    biome?: string;
    encounter_role?: string;
    encounter_category?: string;
    mesh: string;
    thumbnail?: string;
    triangles?: number;
    materials?: string[];
    features?: string[];
}

export function studioCategoryTitle(value: string) {
    return value
        .replace(/-/g, ' ')
        .replace(/\b\w/g, (character) => character.toUpperCase())
}

export async function loadStudioCatalogData() {
    const [buildings, characters, structures, villages, settlements] =
        await Promise.all([
            readStudioAssetJson<{
                buildings: { id: string; name: string; buildingType?: string }[];
            }>('buildings/catalog.json'),
            readStudioAssetJson<{ characters: StudioCharacter[] }>(
                'characters/catalog.json',
            ),
            readStudioAssetJson<{ structures: StudioStructure[] }>(
                'enemy-structures/catalog.json',
            ),
            readStudioAssetJson<{ assets: StudioVillageAsset[] }>(
                'villages/catalog.json',
            ),
            readStudioAssetJson<{ settlements: StudioSettlementAsset[] }>(
                'villages/settlements.json',
            ),
        ])

    const enemyStructureEntries = structures.structures.map((structure) => ({
        ...structure,
        triangles: structure.triangles ?? 0,
    }))
    const enemyCharacters = characters.characters.filter(
        (character) => character.encounter_category !== 'minion',
    )
    const enemyMinions = characters.characters.filter(
        (character) => character.encounter_category === 'minion',
    )
    const biomeNames = [
        ...new Set(villages.assets.flatMap((asset) => asset.biome)),
    ].sort()
    const biomes = biomeNames.map((label) => ({
        slug: label
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, ''),
        label,
        description: 'Biome used by the game world generator.',
    }))
    const decorations = buildings.buildings
        .filter((building) => building.buildingType === 'decoration')
        .map((building) => ({ slug: building.id, label: building.name }))

    const studioCatalogItems = makeStudioCatalogItems({
        decorations,
        settlements: settlements.settlements,
        villages: villages.assets,
        enemyStructures: enemyStructureEntries,
        enemyCharacters,
        enemyMinions,
        biomes,
    })

    return {
        buildings: buildings.buildings,
        villages: villages.assets,
        settlements: settlements.settlements,
        enemyStructureEntries,
        studioCatalogItems,
    }
}
