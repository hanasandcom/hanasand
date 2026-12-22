import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { fetchSharedIncidentFeed } from '../src/utils/dwm/sharedIncidentFeed'
import { incidentFeedFallback, mergeIncidentFeedItems, normalizeIncidentFeed } from '../src/app/incidentFeed'

const daily = normalizeIncidentFeed({ items: [
    { id: 'latest', company: 'Example Ltd', actor: 'A', claimTime: '2026-12-12T23:00:00Z' },
    { id: 'repeat', company: 'EXAMPLE  Ltd.', actor: 'B', claimTime: '2026-12-12T01:00:00Z' },
    { id: 'prior', company: 'Example Ltd', actor: 'A', claimTime: '2026-12-11T23:59:00Z' },
] }).items
for (const mode of ['append', 'replace'] as const) {
    const latest = daily.slice(0, 1)
    const older = daily.slice(1)
    const merged = mode === 'append' ? mergeIncidentFeedItems(latest, older, mode) : mergeIncidentFeedItems(older, latest, mode)
    assert.deepEqual(merged.map(item => item.id), ['latest', 'prior'])
}

const scriptDir = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.resolve(scriptDir, '../.env.local') })
dotenv.config({ path: path.resolve(scriptDir, '../.env') })
dotenv.config({ path: path.resolve(scriptDir, '../../.env') })

const configuredApiBase = process.env.TI_SCRAPER_API_BASE || 'http://ti-scraper:8097'
const configuredServiceToken = process.env.TI_SCRAPER_SERVICE_TOKEN || 'service-token'

let requested: URL | undefined
let presentedToken = ''
const response = await fetchSharedIncidentFeed(
    new URLSearchParams('tenantId=other&organizationId=other&limit=10&offset=20&country=Norway'),
    {
        env: {
            NODE_ENV: 'production',
            TI_SCRAPER_API_BASE: configuredApiBase,
            TI_SCRAPER_SERVICE_TOKEN: configuredServiceToken,
        },
        fetcher: (async (input, init) => {
            requested = new URL(String(input))
            presentedToken = new Headers(init?.headers).get('x-hanasand-service-token') || ''
            return Response.json({ status: 'live', counts: { total: 2101 }, items: [{ id: 'capture-1' }] })
        }) as typeof fetch,
    },
)

assert.equal(response.status, 200)
assert.equal(requested?.pathname, '/v1/dwm/exposure-queue')
assert.equal(requested?.searchParams.get('tenantId'), 'default')
assert.equal(requested?.searchParams.get('organizationId'), null)
assert.equal(requested?.searchParams.get('limit'), '10')
assert.equal(requested?.searchParams.get('offset'), '20')
assert.equal(requested?.searchParams.get('country'), 'Norway')
assert.equal(presentedToken, configuredServiceToken)

const unavailable = await fetchSharedIncidentFeed(new URLSearchParams(), {
    env: { NODE_ENV: 'production', TI_SCRAPER_API_BASE: configuredApiBase },
    fetcher: (() => {
        throw new Error('fetch must not run without the internal service token')
    }) as unknown as typeof fetch,
})
assert.equal(unavailable.status, 503)

const delayed = await fetchSharedIncidentFeed(new URLSearchParams({ limit: '1' }), {
    env: {
        NODE_ENV: 'production',
        TI_SCRAPER_API_BASE: configuredApiBase,
        TI_SCRAPER_SERVICE_TOKEN: configuredServiceToken,
    },
    fetcher: (async (_input, init) => {
        await waitForBackend(3_600, init?.signal)
        return Response.json({
            status: 'stale',
            counts: { total: 2_781 },
            items: [{ id: 'capture-stale', actor: 'Observed actor', company: 'Observed company' }],
        })
    }) as typeof fetch,
    timeoutMs: 4_000,
})
const delayedPayload = await delayed.json() as { status?: string, counts?: { total?: number }, items?: unknown[] }
assert.equal(delayed.status, 200)
assert.equal(delayedPayload.status, 'stale')
assert.equal(delayedPayload.counts?.total, 2_781)
assert.equal(delayedPayload.items?.length, 1)

const checking = incidentFeedFallback('checking', 10)
assert.equal(checking.status, 'checking')
assert.equal(checking.counts?.total, undefined)
assert.equal(checking.page?.total, undefined)

const homePageSource = readFileSync(new URL('../src/app/page.tsx', import.meta.url), 'utf8')
const activityPageSource = readFileSync(new URL('../src/app/activity/page.tsx', import.meta.url), 'utf8')
const activityClientSource = [
    '../src/app/activity/activityClient.tsx',
    '../src/app/activity/activityModel.ts',
    '../src/app/activity/ActivityResults.tsx',
    '../src/app/homepageActivityFeedView.tsx',
].map((file) => readFileSync(new URL(file, import.meta.url), 'utf8')).join('\n')
const homepageActivitySource = [
    'homepageActivityFeed.tsx',
    'useHomepageActivityFeed.ts',
    'requestIncidents.ts',
    'homepageActivityFeedView.tsx',
    'homepageActivityFeedState.ts',
].map((file) => readFileSync(new URL(`../src/app/${file}`, import.meta.url), 'utf8')).join('\n')
const publicIncidentsRouteSource = readFileSync(new URL('../src/app/api/public/incidents/route.ts', import.meta.url), 'utf8')
assert(!homePageSource.includes('|| emptyIncidentFeed'))
assert(!activityPageSource.includes('|| emptyIncidentFeed'))
assert(homepageActivitySource.includes('initialFeed.status') && homepageActivitySource.includes('void refresh()'))
assert(homepageActivitySource.includes('Feed is stale'))
assert(homepageActivitySource.includes('/api/public/incidents'))
assert(homepageActivitySource.includes('root: viewportRef.current'))
assert(homepageActivitySource.includes('setItems((current) => mergeIncidentFeedItems(current, nextFeed.items, mode))'))
assert(homepageActivitySource.includes('items: cachedItems'))
assert(homepageActivitySource.includes('nextOffset: hasMore ? cachedItems.length : null'))
assert(!homepageActivitySource.includes('mergeIncidentFeedItems(current, nextFeed.items, mode).slice(0, CACHE_SIZE)'))
assert(homepageActivitySource.includes('REFRESH_MS = 300_000'))
assert(publicIncidentsRouteSource.includes('private, no-store'))
assert(!homepageActivitySource.includes('Latest activity is refreshing'))
assert(activityClientSource.includes('latestActivityEmptyTitle(status)'))
assert(activityClientSource.includes('Incident feed temporarily unavailable.'))
assert(activityClientSource.includes('No recent activity yet.'))
assert(activityClientSource.includes('Checking live activity.'))

console.log('shared incident feed contract ok')

function waitForBackend(delayMs: number, signal?: AbortSignal | null) {
    return new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, delayMs)
        signal?.addEventListener('abort', () => {
            clearTimeout(timer)
            reject(signal.reason)
        }, { once: true })
    })
}
