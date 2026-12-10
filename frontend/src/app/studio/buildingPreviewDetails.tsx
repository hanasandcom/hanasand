import { Heart, MapPin, Sparkles, Swords, Target } from 'lucide-react'
import { Detail, biomeTone } from './buildingPreviewCharacterDetail'
import StructureStats from './buildingPreviewStructureStats'
import type { BuildingLevelData } from '@/utils/studioBuildings'
import MaterialAreaChart from './materialAreaChart'
import BuildingStats from './buildingStats'

export type Catalog = 'buildings' | 'characters' | 'structures'
export type Entry = {
    id: string
    name: string
    buildingType?: 'town' | 'defense' | 'resource' | 'decoration'
    biome?: string
    spawn_biomes?: string[]
    rarity?: string
    max_level?: number
    mega_structure?: boolean
    enemy_roster?: string[]
    enemy_roster_size?: number
    encounter_roles?: Record<string, string | undefined>
    army_composition?: { character_id: string; count: number }[]
    economy?: {
        hitpoints: number
        production_per_hour: Record<string, number>
        loot_per_victory: Record<string, number>
        level_scaling: Record<string, string>
        loot_note: string
    }
    combat?: {
        hitpoints: number | null
        damage_per_round: number | null
        damage_type: 'single' | 'splash' | null
    }
    materials: string[]
    textureMaps?: string[]
    joint_count?: number
}

export default function BuildingPreviewDetails({
    entry,
    catalog,
    level,
    stats,
    loading,
    showMaterials,
    areas,
}: {
    entry: Entry
    catalog: Catalog
    level: number
    stats?: BuildingLevelData
    loading: boolean
    showMaterials: boolean
    areas: Record<string, number> | null
}) {
    return (
        <>
            {catalog === 'buildings' && (
                <BuildingStats
                    stats={stats}
                    loading={loading}
                    level={level}
                    buildingType={entry.buildingType}
                    buildingId={entry.id}
                />
            )}
            {catalog === 'structures' && <StructureStats entry={entry} level={level} />}
            {catalog === 'characters' && entry.biome && (
                <section
                    aria-label={`${entry.name} combat details`}
                    className='mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2'
                >
                    <Detail
                        icon={<MapPin />}
                        label='Biome'
                        value={entry.biome}
                        tone={biomeTone(entry.biome)}
                    />
                    <Detail
                        icon={<Heart className='fill-rose-600 text-rose-500' />}
                        label='HP'
                        value={entry.combat?.hitpoints ?? 'Not specified'}
                    />
                    <Detail
                        icon={<Swords />}
                        label='Damage / round'
                        value={entry.combat?.damage_per_round ?? 'Not specified'}
                    />
                    <Detail
                        icon={entry.combat?.damage_type === 'splash' ? <Sparkles /> : <Target />}
                        label='Damage type'
                        value={
                            entry.combat?.damage_type === 'splash'
                                ? 'Splash'
                                : entry.combat?.damage_type === 'single'
                                    ? 'Single target'
                                    : 'Not specified'
                        }
                    />
                </section>
            )}
            {(catalog === 'buildings' || catalog === 'structures') && showMaterials && (
                <div id='surface-materials'>
                    {areas ? (
                        <MaterialAreaChart areas={areas} />
                    ) : (
                        <p className='mt-4 text-sm text-ui-secondary'>
                            Surface materials are unavailable while the model loads.
                        </p>
                    )}
                </div>
            )}
            {entry.joint_count ? (
                <p className='mt-1 text-sm text-ui-secondary'>
                    {entry.joint_count} animation joints · {entry.materials.join(' · ')}
                </p>
            ) : null}
        </>
    )
}

