import { studioAssetUrl } from '@/utils/studioBuildings'
import type { Catalog, Entry } from './buildingPreviewModels'

export function artworkForLevel(catalog: Catalog, entry: Entry | undefined, level: number, reference: string | undefined, referenceIds: Record<string, string>) {
    if (catalog === 'characters' || catalog === 'structures') return level === 1 ? entry?.artwork : undefined
    const custom = entry?.levels?.[String(level)]?.artwork
    if (custom) return studioAssetUrl(custom)
    if (entry?.id === 'clan-castle' && level === 0) return '/buildings/reference-sprites/clancastle-ruins-2.webp'
    if (!reference || level < 1) return undefined
    return `/buildings/reference-sprites/${reference}-${level}${entry?.id === 'townhouse' ? '-transparent' : ''}.webp`
}
