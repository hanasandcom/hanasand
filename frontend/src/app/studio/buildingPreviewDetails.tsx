import { Heart, MapPin, Sparkles, Swords, Target } from 'lucide-react'
import type { BuildingLevelData } from '@/utils/studioBuildings'
import MaterialAreaChart from './materialAreaChart'
import BuildingStats from './buildingStats'

type Catalog = 'buildings' | 'characters' | 'structures'
type Entry = { id: string; name: string; buildingType?: 'town' | 'defense' | 'resource' | 'decoration'; biome?: string; spawn_biomes?: string[]; rarity?: string; max_level?: number; mega_structure?: boolean; economy?: { hitpoints: number; production_per_hour: Record<string, number>; loot_per_victory: Record<string, number>; level_scaling: Record<string, string>; loot_note: string }; combat?: { hitpoints: number | null; damage_per_round: number | null; damage_type: 'single' | 'splash' | null }; materials: string[]; textureMaps?: string[]; joint_count?: number }

export default function BuildingPreviewDetails({ entry, catalog, level, stats, loading, showMaterials, areas }: { entry: Entry; catalog: Catalog; level: number; stats?: BuildingLevelData; loading: boolean; showMaterials: boolean; areas: Record<string, number> | null }) {
    return <>
        {catalog === 'buildings' && <BuildingStats stats={stats} loading={loading} level={level} buildingType={entry.buildingType} buildingId={entry.id} />}
        {catalog === 'structures' && <StructureStats entry={entry} level={level} />}
        {catalog === 'characters' && entry.biome && <section aria-label={`${entry.name} combat details`} className='mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2'>
            <Detail icon={<MapPin />} label='Biome' value={entry.biome} tone={biomeTone(entry.biome)} />
            <Detail icon={<Heart className='fill-rose-600 text-rose-500' />} label='HP' value={entry.combat?.hitpoints ?? 'Not specified'} />
            <Detail icon={<Swords />} label='Damage / round' value={entry.combat?.damage_per_round ?? 'Not specified'} />
            <Detail icon={entry.combat?.damage_type === 'splash' ? <Sparkles /> : <Target />} label='Damage type' value={entry.combat?.damage_type === 'splash' ? 'Splash' : entry.combat?.damage_type === 'single' ? 'Single target' : 'Not specified'} />
        </section>}
        {(catalog === 'buildings' || catalog === 'structures') && showMaterials && <div id='surface-materials'>{areas ? <MaterialAreaChart areas={areas} /> : <p className='mt-4 text-sm text-ui-secondary'>Surface materials are unavailable while the model loads.</p>}</div>}
        {entry.joint_count ? <p className='mt-1 text-sm text-ui-secondary'>{entry.joint_count} animation joints · {entry.materials.join(' · ')}</p> : null}
    </>
}

function StructureStats({ entry, level }: { entry: Entry; level: number }) {
    const economy = entry.economy
    if (!economy) return <section aria-label={`${entry.name} game details`} className='mt-4 grid grid-cols-2 gap-3 rounded-lg border border-ui-border bg-ui-canvas p-3 text-sm sm:grid-cols-4'>
        <Stat label='Rarity' value={entry.rarity ?? 'Rare'} />
        <Stat label='Level' value={`${level} / ${entry.max_level ?? 10}`} />
        <Stat label='Hitpoints' value='Balancing in progress' />
        <Stat label='Production' value='Balancing in progress' />
        <Stat label='Spawn biomes' value={(entry.spawn_biomes ?? [entry.biome].filter(Boolean)).join(', ') || 'Unspecified'} wide />
    </section>
    const hpFactor = 1 + Math.max(0, level - 1) * 0.28
    const productionFactor = 1 + Math.max(0, level - 1) * 0.22
    const lootFactor = 1 + Math.max(0, level - 1) * 0.3
    const fmt = (value: number) => Math.round(value).toLocaleString('en-US')
    const resources = (values: Record<string, number>, factor: number) => Object.entries(values).filter(([, value]) => value > 0).map(([key, value]) => `${fmt(value * factor)} ${resourceName(key)}`).join(' · ')
    return <section aria-label={`${entry.name} game details`} className='mt-4 rounded-lg border border-ui-border bg-ui-canvas p-3 text-sm'>
        <dl className='grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4 lg:grid-cols-5'>
            <Stat label='Rarity' value={entry.rarity ?? 'Rare'} rarity={entry.rarity} />
            <Stat label='Level' value={`${level} / ${entry.max_level ?? 10}`} />
            <Stat label='Hitpoints' value={fmt(economy.hitpoints * hpFactor)} />
            <Stat label='Production / hour' value={resources(economy.production_per_hour, productionFactor)} wide />
            <Stat label='Loot on defeat' value={resources(economy.loot_per_victory, lootFactor)} wide />
            <Stat label='Spawn biomes' value={(entry.spawn_biomes ?? [entry.biome].filter(Boolean)).join(', ') || 'Unspecified'} wide />
        </dl>
        <p className='mt-3 border-t border-ui-border pt-2 text-xs text-ui-secondary'>Level stats scale by: HP {economy.level_scaling.hitpoints}; production {economy.level_scaling.production}. {economy.loot_note}</p>
        {entry.mega_structure && <p className='mt-2 text-xs font-semibold text-ui-primary'>Mega structure · {resources(economy.loot_per_victory, 1)} level 10 reward</p>}
    </section>
}

function resourceName(key: string) {
    return ({ gold: 'gold', lumber: 'lumber', wheat: 'wheat', xp_bottles: 'XP bottles', scrolls: 'scrolls', emeralds: 'emeralds', pearls: 'pearls' } as Record<string, string>)[key] ?? key
}

function Stat({ label, value, wide = false, rarity }: { label: string; value: string; wide?: boolean; rarity?: string }) {
    const tone = rarity === 'Legendary' ? 'text-amber-300' : rarity === 'Mythic' ? 'text-fuchsia-300' : rarity === 'Epic' ? 'text-violet-300' : rarity === 'Rare' ? 'text-sky-300' : 'text-ui-primary'
    return <div className={`min-w-0 ${wide ? 'col-span-2 sm:col-span-2 lg:col-span-2' : ''}`}><dt className='text-xs text-[#676770] dark:text-[#95959e]'>{label}</dt><dd className={`mt-1 leading-snug ${rarity ? tone : 'text-ui-primary'}`}>{value}</dd></div>
}

function biomeTone(biome: string) {
    const name = biome.toLowerCase()
    if (/glacial|ice|snow|frost|alpine|tundra|arctic/.test(name)) return 'border-sky-300/25 bg-sky-400/10 text-sky-200'
    if (/reef|ocean|sea|coast|river|lake|aquatic|water/.test(name)) return 'border-blue-300/25 bg-blue-400/10 text-blue-200'
    if (/desert|dune|sand|salt pan|canyon/.test(name)) return 'border-amber-300/25 bg-amber-400/10 text-amber-200'
    if (/volcan|ember|ash|lava|kiln/.test(name)) return 'border-orange-300/25 bg-orange-400/10 text-orange-200'
    return 'border-emerald-300/25 bg-emerald-400/10 text-emerald-200'
}

function Detail({ icon, label, value, tone }: { icon: React.ReactElement; label: string; value: string | number; tone?: string }) {
    return <div className={`flex min-w-0 items-center gap-3 rounded-md border px-4 py-3 ${tone ?? 'border-ui-border bg-ui-canvas'}`}>
        <span aria-hidden='true' className='h-5 w-5 shrink-0 text-ui-secondary [&>svg]:h-5 [&>svg]:w-5'>{icon}</span>
        <span className='min-w-0'><span className={`block text-xs ${tone ?? 'text-ui-secondary'}`}>{label}</span><span className='block truncate text-base font-medium text-ui-primary'>{value}</span></span>
    </div>
}
