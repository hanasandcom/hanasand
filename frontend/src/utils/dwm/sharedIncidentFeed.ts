import { tiScraperApiBase } from './scraperApiBase'

const allowedParams = new Set(['limit', 'offset', 'q', 'company', 'actor', 'category', 'size', 'country', 'from', 'to'])
export const INCIDENT_FEED_TIMEOUT_MS = 8000
const productionIncidentsUrl = 'https://hanasand.com/api/public/exposure-queue'

export async function fetchSharedIncidentFeed(
    searchParams: Pick<URLSearchParams, 'entries'> = new URLSearchParams(),
    options: {
        env?: Record<string, string | undefined>
        fetcher?: typeof fetch
        timeoutMs?: number
    } = {},
) {
    const env = options.env ?? process.env
    const isDevelopment = env.NODE_ENV === 'development'
    const fetcher = options.fetcher ?? fetch
    const timeoutMs = options.timeoutMs ?? INCIDENT_FEED_TIMEOUT_MS
    const target = new URL('/v1/dwm/exposure-queue', tiScraperApiBase(env))
    for (const [key, value] of searchParams.entries()) {
        if (allowedParams.has(key)) target.searchParams.append(key, value)
    }
    if (!target.searchParams.has('limit')) target.searchParams.set('limit', '100')
    if (!target.searchParams.has('offset')) target.searchParams.set('offset', '0')
    target.searchParams.set('tenantId', 'default')

    // Local frontend development commonly runs without a local scraper. Use
    // its data when healthy, otherwise keep the activity poll working via prod.
    const fallbackToProduction = async () => {
        const url = new URL(productionIncidentsUrl)
        for (const [key, value] of target.searchParams.entries()) {
            if (key !== 'tenantId') url.searchParams.append(key, value)
        }
        const response = await fetcher(url, {
            cache: 'no-store',
            signal: AbortSignal.timeout(timeoutMs),
        })
        const headers = new Headers(response.headers)
        headers.set('x-hanasand-exposure-source', 'production-fallback')
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
    }

    const serviceToken = env.TI_SCRAPER_SERVICE_TOKEN?.trim()
    if (!serviceToken) {
        if (isDevelopment) return fallbackToProduction()
        return Response.json({ error: { code: 'ti_backend_unavailable', message: 'Threat activity is temporarily unavailable.' } }, { status: 503 })
    }

    try {
        const response = await fetcher(target, {
            cache: 'no-store',
            headers: { 'x-hanasand-service-token': serviceToken },
            signal: AbortSignal.timeout(timeoutMs),
        })
        if (isDevelopment && response.status >= 500) return fallbackToProduction()
        return response
    } catch (error) {
        if (isDevelopment) return fallbackToProduction()
        throw error
    }
}
