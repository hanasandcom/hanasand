import { studioAssetUrl, type BuildingLevelData } from '@/utils/studioBuildings'
import { type BuildingType } from './buildingSort'
type Variant = { level: number, mesh: string, triangles: number, fallback_mesh?: string }
export type Entry = { id: string, name: string, buildingType?: BuildingType, unlockCastleLevel?: number, mesh: string, triangles: number, variants?: Variant[], model_status?: string, materials: string[], features: string[], material_area_m2?: Record<string, number>, joint_count?: number, bounds: { min: number[], max: number[] }, levels?: Record<string, BuildingLevelData> }
export type Catalog = 'buildings' | 'characters'
export const levelLabel = (level: number) => level === 0 ? 'Ruins' : `Level ${level}`
export const selectedModel = (entry: Entry, level: number) => entry.variants ? entry.variants.find(variant => variant.level === level) : level === 1 && entry.mesh ? entry : undefined
export const modelPath = (catalog: Catalog, mesh: string) => mesh.startsWith('/api/studio/building-assets/') ? studioAssetUrl(mesh) : `/${catalog}/${mesh}`
