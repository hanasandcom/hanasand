import enemyStructureCatalog from '../../../public/enemy-structures/catalog.json'
import enemyCharacterCatalog from '../../../public/characters/catalog.json'
import { villageCatalog } from './villageAssets'

const biomeNames = [
    'DeepOcean', 'Ocean', 'AbyssalTrench', 'CoralReef', 'KelpForest', 'GlacialIceShelf', 'Beach', 'MangroveForest',
    'SnowyMountain', 'Alpine', 'CloudForest', 'Tundra', 'SnowySavanna', 'Desert', 'Rainforest', 'TropicalForest',
    'BambooForest', 'GiantThornwood', 'Savanna', 'Chaparral', 'Steppe', 'WheatField', 'SmallRiver', 'LargeRiver',
    'SmallLake', 'LakeEdge', 'XericBasin', 'BorealForest', 'Shrubland', 'RedwoodForest', 'PetrifiedForest',
    'BadlandsHoodoos', 'WhiteSandDesert', 'SaltPan', 'LimestoneKarst', 'AlpineWildflowerMeadow', 'PeatMoor',
    'VolcanicAshFields', 'TemperateRainforest', 'TidalMudflat', 'Grassland', 'SpruceForest', 'BirchForest',
    'OakForest', 'TropicalArchipelago', 'SnowyIsland', 'MountainIsland', 'AlpineIsland', 'Volcano',
    'GeothermalGeyserBasin', 'Canyon', 'Fjord', 'Valley', 'FloodedGrassland', 'Marsh', 'Swamp', 'Bog', 'Fen',
    'Estuary', 'PolarIceCap',
]

export const enemyStructureEntries = enemyStructureCatalog.structures

export const studioBiomes = biomeNames.map(name => ({
    slug: name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(),
    label: name.replace(/([a-z0-9])([A-Z])/g, '$1 $2'),
}))

export const studioCategories = {
    base: ['decorations', 'pets'],
    villages: ['buildings', 'pets', 'animals', 'decorations', 'plants'],
    enemies: ['structures', 'characters', 'minions'],
    terrain: ['biomes', 'minerals', 'plants'],
    weather: ['clouds', 'precipitation', 'thunderstorms', 'tropical-cyclones', 'severe-storms'],
    // Keep the older world routes available while the Studio navigation moves to Terrain.
    world: ['biomes', 'terrain', 'plants', 'animals'],
} as const

export type StudioCatalogItem = { slug: string; label: string; description?: string; biome?: string; role?: string; mesh?: string; preview?: string; thumbnail?: string; concept?: string; triangles?: number; materials?: string[]; textureMaps?: string[]; glbBytes?: number; meshCount?: number; materialCount?: number }

const items = (names: string[], description: string): StudioCatalogItem[] => names.map(name => ({
    slug: name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase(),
    label: name.replace(/([a-z0-9])([A-Z])/g, '$1 $2'),
    description,
}))

const enemyCharacterItem = (character: (typeof enemyCharacterCatalog.characters)[number]) => ({
    slug: character.id,
    label: character.name,
    biome: character.biome,
    role: character.encounter_role,
    mesh: character.mesh,
    thumbnail: character.thumbnail,
    triangles: character.triangles,
    materials: character.materials,
    description: character.features?.join(' · ') ?? `${character.biome ?? 'Unknown biome'} enemy`,
})

export const studioCatalogItems: Record<string, StudioCatalogItem[]> = {
    'base/decorations': [
        { slug: 'flower-bed', label: 'Flower Bed', description: 'A planted flower bed.' },
        { slug: 'hero-statue', label: 'Hero Statue', description: 'A monument to a village hero.' },
        { slug: 'small-tree', label: 'Small Tree', description: 'A small ornamental tree.' },
        { slug: 'stone-statue', label: 'Stone Statue', description: 'A small stone monument.' },
    ],
    'base/pets': [],
    'villages/buildings': villageCatalog.map(asset => ({ slug: asset.slug, label: asset.label, description: asset.description, biome: asset.biome[0], role: `${asset.kind} · ${asset.acquisition}` })),
    'villages/pets': [],
    'villages/animals': [],
    'villages/decorations': [],
    'villages/plants': [],
    'enemies/structures': enemyStructureCatalog.structures.map(structure => ({
        slug: structure.slug, label: structure.name, description: structure.description, biome: structure.biome,
        role: structure.role, mesh: structure.mesh, preview: structure.preview,
        concept: structure.slug === 'reef-bastion' ? '/enemy-structures/concepts/reef-bastion.webp' : undefined,
        triangles: structure.triangles, materials: structure.materials, textureMaps: structure.texture_maps,
    })),
    'enemies/characters': enemyCharacterCatalog.characters.filter(character => character.encounter_category !== 'minion').map(enemyCharacterItem),
    'enemies/minions': enemyCharacterCatalog.characters.filter(character => character.encounter_category === 'minion').map(enemyCharacterItem),
    'enemies/plants': [],
    'terrain/biomes': studioBiomes.map(biome => ({ ...biome, description: 'Biome used by the game world generator.' })),
    'terrain/minerals': items([
        'Bauxite', 'Coal', 'CopperOre', 'GoldOre', 'Hematite', 'Limestone', 'Magnetite', 'Obsidian',
        'Quartz', 'Salt', 'SilverOre', 'Sulfur', 'TinOre',
    ], 'Terrain mineral design seed; connect a game asset and gameplay rules before runtime use.'),
    'terrain/plants': items([
        'OakTree', 'SpruceTree', 'BirchTree', 'Mangrove', 'CloudForestTree', 'Bamboo', 'GiantThornwood',
        'RainforestTree', 'TropicalTree', 'SwampTree', 'DesertShrub',
    ], 'Plant family used in world scenery.'),
    'weather/clouds': items([
        'Altocumulus', 'Altostratus', 'Cirrocumulus', 'Cirrostratus', 'Cirrus', 'Cumulonimbus', 'Cumulus',
        'LenticularCloud', 'MammatusCloud', 'RollCloud', 'ShelfCloud', 'Stratocumulus', 'Stratus', 'WallCloud',
    ], 'Weather design seed; cloud formation is not yet connected to a game simulation.'),
    'weather/precipitation': items([
        'Drizzle', 'FreezingRain', 'Graupel', 'Hail', 'IcePellets', 'Rain', 'Snow', 'Sleet',
    ], 'Weather design seed; precipitation is not yet connected to a game simulation.'),
    'weather/thunderstorms': items([
        'DryThunderstorm', 'ElevatedThunderstorm', 'MulticellStorm', 'PulseStorm', 'SingleCellStorm',
        'SquallLine', 'Supercell',
    ], 'Weather design seed; storm behavior is not yet connected to a game simulation.'),
    'weather/tropical-cyclones': items([
        'TropicalDepression', 'TropicalStorm', 'Hurricane', 'Typhoon', 'Orcan', 'Cyclone',
    ], 'Weather design seed; tropical cyclone behavior is not yet connected to a game simulation.'),
    'weather/severe-storms': items([
        'Blizzard', 'Derecho', 'Downburst', 'DustStorm', 'Haboob', 'IceStorm', 'Tornado', 'Waterspout',
    ], 'Weather design seed; severe storm behavior is not yet connected to a game simulation.'),
    'world/biomes': studioBiomes.map(biome => ({ ...biome, description: 'Biome used by the game world generator.' })),
    'world/terrain': items([
        'ImpactCrater', 'ObsidianCaldera', 'GlassDunes', 'BasaltPillarField', 'BioluminescentTidePools',
        'FossilReefCoast', 'ThunderHotspot', 'RedCloudPlateau', 'MirrorSaltFlat', 'FireflyGlade', 'AshenCrownHighlands',
        'SnowyIsland', 'MountainIsland', 'AlpineIsland', 'Volcano', 'GeothermalGeyserBasin',
    ], 'Terrain feature used in the game world.'),
    'world/plants': items([
        'OakTree', 'SpruceTree', 'BirchTree', 'Mangrove', 'CloudForestTree', 'Bamboo', 'GiantThornwood',
        'RainforestTree', 'TropicalTree', 'SwampTree', 'DesertShrub',
    ], 'Procedural plant family used in world scenery.'),
    'world/animals': [
        { slug: 'fish', label: 'Fish', description: 'Ambient sea life in the game world.' },
        { slug: 'crab', label: 'Crab', description: 'Ambient sea life in the game world.' },
    ],
}

export function studioCategoryTitle(value: string) {
    return value.replace(/-/g, ' ').replace(/\b\w/g, character => character.toUpperCase())
}
