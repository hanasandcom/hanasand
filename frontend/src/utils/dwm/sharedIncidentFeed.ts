import { tiScraperApiBase } from './scraperApiBase'

const allowedParams = new Set(['limit', 'offset', 'q', 'company', 'actor', 'category', 'size', 'country', 'from', 'to'])
export const INCIDENT_FEED_TIMEOUT_MS = 8000
const productionIncidentsUrl = 'https://hanasand.com/api/public/exposure-queue'

// Share only unfiltered public first pages. Never cache private searches or failures.
type Page = { body: string, at: number }
const pages = new Map<string, Page>()
const pending = new Map<string, Promise<Response>>()

function unavailable() {
    return Response.json({ error: { code: 'ti_backend_unavailable', message: 'Threat activity is temporarily unavailable.' } },
        { status: 503, headers: { 'retry-after': '5' } })
}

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

    const key = !isDevelopment && target.searchParams.get('offset') === '0'
        && target.searchParams.size === 3 && ['10', '25', '50', '100'].includes(target.searchParams.get('limit')!)
        ? target.href : undefined
    const cached = key ? pages.get(key) : undefined
    if (cached && Date.now() - cached.at < 5000) return new Response(cached.body, { headers: { 'content-type': 'application/json' } })

    async function load(): Promise<Response> {
        try {
            const response = await fetcher(target, {
                cache: 'no-store',
                headers: { 'x-hanasand-service-token': serviceToken! },
                signal: AbortSignal.timeout(timeoutMs),
            })
            if (response.status >= 500) {
                await response.body?.cancel()
                throw new Error('Feed unavailable')
            }
            if (!response.ok) return response
            // Consume the body under the same deadline. A late abort must not
            // escape into the route after HTTP headers have been committed.
            const body = await response.text()
            const feed = JSON.parse(body)
            if (key && Array.isArray(feed?.items) && body.length <= 2_000_000) pages.set(key, { body, at: Date.now() })
            return new Response(body, { headers: { 'content-type': 'application/json' } })
        } catch {
            if (isDevelopment) return fallbackToProduction()
            if (cached && Date.now() - cached.at <= 120_000) {
                return Response.json({ ...JSON.parse(cached.body), status: 'stale' },
                    { headers: { 'x-hanasand-exposure-source': 'last-success' } })
            }
            return unavailable()
        }
    }
    if (!key) return load()
    const current = pending.get(key)
    if (current) return (await current).clone()
    const request = load().finally(() => pending.delete(key))
    pending.set(key, request)
    return (await request).clone()
}
