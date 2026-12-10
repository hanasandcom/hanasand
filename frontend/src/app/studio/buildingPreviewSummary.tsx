import BuildingPreviewDetails from './buildingPreviewDetails'
import type { Catalog, Entry } from './buildingPreviewModels'
import type { BuildingLevelData } from '@/utils/studioBuildings'

type Props = {
    entry?: Entry
    catalog: Catalog
    level: number
    stats?: BuildingLevelData
    loading: boolean
    showMaterials: boolean
    areas: Record<string, number> | null
    error: string
}

export default function BuildingPreviewSummary({
    entry, catalog, level, stats, loading, showMaterials, areas, error,
}: Props) {
    return (
        <>
            {error && <p role='alert' className='mt-2 text-sm text-red-400'>{error}</p>}
            {entry && (
                <BuildingPreviewDetails
                    entry={entry}
                    catalog={catalog}
                    level={level}
                    stats={stats}
                    loading={loading}
                    showMaterials={showMaterials}
                    areas={areas}
                />
            )}
        </>
    )
}
