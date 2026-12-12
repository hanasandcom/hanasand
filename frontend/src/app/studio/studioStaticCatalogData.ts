import type {
    StudioCatalogItem,
    StudioSettlementAsset,
    StudioVillageAsset,
} from './studioNavigationData'
import { makeStudioWorldCatalogItems } from './studioWorldCatalogData'

type StudioCharacter = {
    id: string;
    name: string;
    biome?: string;
    encounter_role?: string;
    mesh: string;
    thumbnail?: string;
    triangles?: number;
    materials?: string[];
    features?: string[];
}

type StudioStructure = {
    slug: string;
    name: string;
    description?: string;
    biome?: string;
    role?: string;
    mesh: string;
    preview?: string;
    triangles: number;
    materials?: string[];
    texture_maps?: string[];
}

function enemyCharacterItem(character: StudioCharacter): StudioCatalogItem {
    return {
        slug: character.id,
        label: character.name,
        biome: character.biome,
        role: character.encounter_role,
        mesh: character.mesh,
        thumbnail: character.thumbnail,
        triangles: character.triangles,
        materials: character.materials,
        description:
      character.features?.join(' · ') ??
      `${character.biome ?? 'Unknown biome'} enemy`,
    }
}

export function makeStudioCatalogItems(data: {
    decorations: StudioCatalogItem[];
    settlements: StudioSettlementAsset[];
    villages: StudioVillageAsset[];
    enemyStructures: StudioStructure[];
    enemyCharacters: StudioCharacter[];
    enemyMinions: StudioCharacter[];
    biomes: StudioCatalogItem[];
}): Record<string, StudioCatalogItem[]> {
    return {
        'base/decorations': data.decorations,
        'base/pets': [],
        'towns/villages': data.settlements.map((item) => ({
            slug: item.slug,
            label: item.label,
            description: item.description,
            biome: item.biome,
            role: `${item.size} · ${item.buildingCount} buildings`,
            preview: item.preview,
        })),
        'towns/buildings': data.villages.map((asset) => ({
            slug: asset.slug,
            label: asset.label,
            description: asset.description,
            biome: asset.biome[0],
            role: asset.resource ?? asset.kind,
        })),
        'towns/pets': [],
        'towns/animals': [],
        'towns/decorations': [],
        'towns/plants': [],
        'enemies/structures': data.enemyStructures.map((structure) => ({
            slug: structure.slug,
            label: structure.name,
            description: structure.description,
            biome: structure.biome,
            role: structure.role,
            mesh: structure.mesh,
            preview: structure.preview,
            concept:
        structure.slug === 'reef-bastion'
            ? '/enemy-structures/concepts/reef-bastion.png'
            : undefined,
            triangles: structure.triangles,
            materials: structure.materials,
            textureMaps: structure.texture_maps,
        })),
        'enemies/characters': data.enemyCharacters.map(enemyCharacterItem),
        'enemies/minions': data.enemyMinions.map(enemyCharacterItem),
        'enemies/plants': [],
        ...makeStudioWorldCatalogItems(data.biomes),
    }
}
