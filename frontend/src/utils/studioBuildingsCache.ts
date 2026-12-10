import type { StudioBuilding } from './studioBuildingTypes'

export const hiddenBuildingIds = new Set(['launcher', 'wheat-field'])
const CLIENT_CACHE_KEY = 'studio-buildings-cache:v1'
export const CLIENT_REQUEST_WINDOW_MS = 5000
export const CLIENT_ALLOWED_REQUESTS = 3
export const CACHE_TTL_MS = 5000
type ClientCatalogCache = {
    entries: StudioBuilding[]
    fetchedAt: number
    windowStartedAt: number
    requestsInWindow: number
}

export function readClientCache(): ClientCatalogCache | undefined {
    if (typeof window === 'undefined') return undefined
    try {
        const value = JSON.parse(
            window.sessionStorage.getItem(CLIENT_CACHE_KEY) || 'null',
        ) as ClientCatalogCache | null
        return value &&
            Array.isArray(value.entries) &&
            Number.isFinite(value.fetchedAt) &&
            Number.isFinite(value.windowStartedAt) &&
            Number.isSafeInteger(value.requestsInWindow)
            ? value
            : undefined
    } catch {
        return undefined
    }
}

export function getCachedStudioBuildings(): StudioBuilding[] | undefined {
    return readClientCache()?.entries
}

export function writeClientCache(value: ClientCatalogCache) {
    try {
        window.sessionStorage.setItem(CLIENT_CACHE_KEY, JSON.stringify(value))
    } catch {
        /* Cache is optional. */
    }
}
