import type { FastifyRequest } from 'fastify'
import hasInternalToken from '#utils/auth/internalToken.ts'
import hasVmPortRouteToken from '#utils/auth/vmPortRouteToken.ts'

export const internalTokenRoutes = new Map<string, string>([
    ['POST /api/internal/ai-agent-tools', 'service:ai-agent-tools'],
    ['GET /api/vms/names', 'service:vm-sync'],
    ['POST /api/vm', 'service:vm-sync'],
    ['POST /api/vm/details', 'service:vm-sync'],
    ['POST /api/vms/shutdown', 'service:vm-sync'],
    ['DELETE /api/vms', 'service:vm-sync'],
    ['POST /api/vms/internal/:name/provision', 'service:vm-provision'],
    ['GET /api/vms/internal/:name/status', 'service:vm-status'],
    ['POST /api/vms/internal/:name/:action', 'service:vm-action'],
    ['POST /api/vms/internal/application-traffic', 'service:vm-port-routes'],
    ['POST /api/vms/internal/public-ports/wake', 'service:vm-port-routes'],
    ['GET /api/vms/internal/public-ports', 'service:vm-port-routes'],
    ['POST /api/status/ingest', 'service:status-ingest'],
])

export function matchesInternalTokenRoute(req: FastifyRequest, service: string) {
    if (service === 'service:vm-port-routes') return hasVmPortRouteToken(req)
    return hasInternalToken(req)
}


export function isInfrastructureWebSocketPath(path: string) {
    return path.startsWith('/api/client/ws/')
}

export function isTrustedStatusIngest(req: FastifyRequest, path: string) {
    return req.method.toUpperCase() === 'POST'
        && path === '/api/status/ingest'
        && hasInternalToken(req)
}

export function resolveRouteRule(settings: RateLimitSettings, method: string, route: string, scope: RateLimitScope) {
    const override = settings.overrides.find((entry) =>
        entry.enabled
        && entry.scope === scope
        && entry.method === method.toUpperCase()
        && entry.route === route
    )

    if (override) {
        return {
            windowMs: override.windowMs,
            maxRequests: override.maxRequests,
        }
    }

    // Contact submissions generate authenticated mail notifications, so keep
    // this public route substantially tighter than ordinary anonymous API use.
    if (scope === 'anonymous' && method.toUpperCase() === 'POST' && route === '/api/commercial/contact-requests') {
        return { windowMs: 60 * 60_000, maxRequests: 5 }
    }

    return settings.defaults[scope]
}

// Public, immutable model and artwork downloads have their own bounded quota.
export function studioAssetRule(settings: RateLimitSettings, method: string, route: string, scope: RateLimitScope) {
    if (scope !== 'anonymous' || method.toUpperCase() !== 'GET' || route !== '/api/studio/building-assets/:id') return null
    const configured = settings.overrides.find(entry => entry.enabled && entry.scope === scope && entry.method === 'GET' && entry.route === route)
    return configured ? { windowMs: configured.windowMs, maxRequests: configured.maxRequests } : { windowMs: 60_000, maxRequests: 360 }
}
