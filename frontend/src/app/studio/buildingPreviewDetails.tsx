import { Heart, MapPin, Sparkles, Swords, Target } from 'lucide-react'
import type { BuildingLevelData } from '@/utils/studioBuildings'
import MaterialAreaChart from './materialAreaChart'
import BuildingStats from './buildingStats'

type Catalog = 'buildings' | 'characters' | 'structures'
type Entry = { id: string; name: string; buildingType?: 'town' | 'defense' | 'resource' | 'decoration'; biome?: string; combat?: { hitpoints: number | null; damage_per_round: number | null; damage_type: 'single' | 'splash' | null }; materials: string[]; textureMaps?: string[]; joint_count?: number }

export default function BuildingPreviewDetails({ entry, catalog, level, stats, loading, showMaterials, areas }: { entry: Entry; catalog: Catalog; level: number; stats?: BuildingLevelData; loading: boolean; showMaterials: boolean; areas: Record<string, number> | null }) {
    return <>
        {catalog === 'buildings' && <BuildingStats stats={stats} loading={loading} level={level} buildingType={entry.buildingType} buildingId={entry.id} />}
        {catalog === 'structures' && <p className='mt-4 text-sm text-ui-secondary'>{entry.materials.length} PBR {entry.materials.length === 1 ? 'material' : 'materials'} · {(entry.textureMaps?.length ? entry.textureMaps : ['base color', 'roughness', 'normal', 'ambient occlusion']).join(', ')} maps</p>}
        {catalog === 'characters' && entry.biome && <section aria-label={`${entry.name} combat details`} className='mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4'>
            <Detail icon={<MapPin />} label='Biome' value={entry.biome} />
            <Detail icon={<Heart />} label='HP' value={entry.combat?.hitpoints ?? 'Not specified'} />
            <Detail icon={<Swords />} label='Damage / round' value={entry.combat?.damage_per_round ?? 'Not specified'} />
            <Detail icon={entry.combat?.damage_type === 'splash' ? <Sparkles /> : <Target />} label='Damage type' value={entry.combat?.damage_type === 'splash' ? 'Splash' : entry.combat?.damage_type === 'single' ? 'Single target' : 'Not specified'} />
        </section>}
        {(catalog === 'buildings' || catalog === 'structures') && showMaterials && <div id='surface-materials'>{areas ? <MaterialAreaChart areas={areas} /> : <p className='mt-4 text-sm text-ui-secondary'>Surface materials are unavailable while the model loads.</p>}</div>}
        {entry.joint_count ? <p className='mt-1 text-sm text-ui-secondary'>{entry.joint_count} animation joints · {entry.materials.join(' · ')}</p> : null}
    </>
}

function Detail({ icon, label, value }: { icon: React.ReactElement; label: string; value: string | number }) {
    return <div className='flex min-w-0 items-center gap-2 rounded-md bg-ui-canvas px-3 py-2'>
        <span aria-hidden='true' className='h-4 w-4 shrink-0 text-ui-secondary [&>svg]:h-4 [&>svg]:w-4'>{icon}</span>
        <span className='min-w-0'><span className='block text-xs text-ui-secondary'>{label}</span><span className='block truncate text-sm text-ui-primary'>{value}</span></span>
    </div>
}
