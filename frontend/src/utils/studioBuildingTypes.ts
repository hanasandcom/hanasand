export type BuildingLevelData = {
    xpReward?: number
    artwork?: string
    hitpoints?: number
    attackDamage?: number
    attackRange?: number
    attackCooldownSeconds?: number
    splashRadius?: number
    attackStyle?: 'single' | 'splash' | 'none'
    attackTargets?: 'ground' | 'air' | 'both' | 'none'
    production?: string
    productionRate?: number
    productionPeriodSeconds?: number
    capacity?: number
    resource?: string
    upgradeCost?: string
    upgradeCostResources?: Record<string, number>
    upgradeCostOptions?: Array<Record<string, number>>
    upgradeTime?: string
    wagonTrip?: {
        durationSeconds: number
        slots: number
        wood: number
        wheat: number
        gold: number
    }
}
export type StudioBuilding = {
    id: string
    name: string
    buildingType?: 'town' | 'defense' | 'resource' | 'decoration'
    unlockCastleLevel?: number
    mesh: string
    triangles: number
    materials: string[]
    features: string[]
    bounds: { min: number[]; max: number[] }
    variants?: { level: number; mesh: string; triangles: number; fallback_mesh?: string }[]
    levels?: Record<string, BuildingLevelData>
}
