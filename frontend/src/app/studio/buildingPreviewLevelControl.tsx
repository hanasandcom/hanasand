import LevelSelector from './levelSelector'
import type { Catalog, Entry } from './buildingPreviewModels'

type Props = {
    entry?: Entry;
    catalog: Catalog;
    level: number;
    reference?: string;
    controlSize: number;
    onSelect: (value: number) => void;
}

export default function BuildingPreviewLevelControl({
    entry,
    catalog,
    level,
    reference,
    controlSize,
    onSelect,
}: Props) {
    const show = entry && (
        (catalog === 'buildings' && !(entry.buildingType === 'decoration' && (entry.variants?.length ?? 0) < 2)) ||
    (catalog === 'structures' && (entry.max_level ?? 1) > 1)
    )
    if (!entry || !show) return null
    return (
        <div style={{ top: `calc(16px + ${controlSize}px)` }} className='absolute bottom-3 right-3'>
            <LevelSelector
                variants={entry.variants ?? (entry.mesh ? [{ level: 1, mesh: entry.mesh, triangles: entry.triangles }] : [])}
                level={level}
                hasArtwork={catalog === 'structures' || !!reference ||
          Object.keys(entry.levels ?? {}).some((value) => Number(value) > 1)}
                label={catalog === 'structures' ? 'Structure level' : 'Building level'}
                onSelect={onSelect}
            />
        </div>
    )
}
