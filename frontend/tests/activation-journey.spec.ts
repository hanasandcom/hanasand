import { expect, test } from '@playwright/test'
import { registerFixtureBundle } from './fixtureBundle'

const fixture = registerFixtureBundle({
    entrypoint: 'tests/fixtures/activation-journey.tsx',
    directoryPrefix: 'hanasand-activation-',
    define: 'process.env={"NODE_ENV":"production"}',
})

test('organization setup verifies delivery, saves paused and previews aggregate counts', async ({ page }) => {
    const sent: unknown[] = []
    let ready = false
    await page.route('**/*', route => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin !== 'https://setup.test') return route.abort()
        if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'application/javascript', body: fixture.bundle })
        if (url.pathname === '/') return route.fulfill({
            contentType: 'text/html', body: '<div id="root"></div><script src="/fixture.js"></script>',
        })
        if (url.pathname === '/api/organizations/fictional/alert-readiness') return route.fulfill({ json: {
            alertReadiness: { organizationId: 'fictional', activeMemberCount: 2, readinessProof: {
                counts: { activeWatchlistTermCount: 3 }, readiness: { organizationCanGenerateAlerts: true },
            } },
        } })
        if (url.pathname === '/api/organizations/fictional/webhooks') {
            if (request.method() === 'POST') {
                sent.push(request.postDataJSON())
                return route.fulfill({ json: {} })
            }
            return route.fulfill({ json: {
                destinations: [{ id: 'h', status: 'active', name: 'Existing' }],
                destinationHealth: [{ orgId: 'fictional', destinationId: 'h', ready, liveDeliveryEnabled: true }],
            } })
        }
        if (url.searchParams.get('organizationId') !== 'fictional') return route.abort()
        if (url.pathname === '/api/findings/webhooks/deliveries') return route.fulfill({ json: { deliveries: [] } })
        if (url.pathname === '/api/findings/alerts') return route.fulfill({ json: {
            alerts: [{ id: '1', firstSeenAt: new Date(Date.now() - 60000).toISOString(), matchedTerm: { kind: 'vendor', value: 'Private' } }],
        } })
        return route.abort()
    })
    await page.goto('https://setup.test/')
    await expect(page.getByText(/3 of 4 checks confirmed/)).toBeVisible()
    await page.getByLabel('Destination name').fill('Alerts')
    await page.getByLabel('HTTPS endpoint').fill('https://hooks.slack.com/services/example')
    await page.getByRole('button', { name: 'Save paused destination' }).click()
    await expect(page.getByText(/Use the Slack or verified email/)).toBeVisible()
    expect(sent).toEqual([])
    await page.getByLabel('HTTPS endpoint').fill('https://example.test/hook')
    await page.getByRole('button', { name: 'Save paused destination' }).click()
    await expect(page.getByText('Destination saved.')).toBeVisible()
    expect(sent).toEqual([{ kind: 'webhook', name: 'Alerts', status: 'paused', endpointUrl: 'https://example.test/hook' }])
    ready = true
    await page.getByRole('button', { name: 'Check again' }).click()
    await expect(page.getByText(/4 of 4 checks confirmed/)).toBeVisible()
    await page.getByText(/Report exports/).click()
    await page.getByRole('button', { name: 'GitHub' }).click()
    await page.getByRole('button', { name: 'Preview counts' }).click()
    const link = page.getByRole('link', { name: 'Download metrics for GitHub' })
    await expect(link).toBeVisible()
    const data = JSON.parse(decodeURIComponent((await link.getAttribute('href'))!.split(',')[1]))
    expect(data.metrics[2].now).toBe(1)
    expect(JSON.stringify(data)).not.toContain('Private')
})
