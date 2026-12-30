import { expect, test } from '@playwright/test'
import { registerFixtureBundle } from './fixtureBundle'

const fixture = registerFixtureBundle({
    entrypoint: 'tests/fixtures/service-operations.tsx', directoryPrefix: 'service-operations-', define: 'process.env={"NODE_ENV":"production"}',
})

test('evidence review and scheduled checks need separate explicit actions', async ({ page }) => {
    const posts: unknown[] = []
    const recovery: string[] = []
    const requests: string[] = []
    await page.route('https://operations.test/**', route => {
        const req = route.request()
        const url = new URL(req.url())
        const path = url.pathname
        if (path === '/api/backend/service-recovery/run-1') {
            if (req.method() === 'GET') return route.fulfill({ json: { policy: recovery.at(-1) === 'enable'
                ? { enabled: true, restarts: 0, history: [], expires: new Date() } : null } })
            const { action } = req.postDataJSON()
            recovery.push(action)
            if (action === 'inspect') return route.fulfill({ json: { service: 'api', vm: 'web-01', container: 'a'.repeat(64), uuid: 'vm' } })
            return route.fulfill({ json: { policy: { enabled: action === 'enable', restarts: 0, history: [], expires: new Date() } } })
        }
        if (path === '/fixture.js') return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: fixture.bundle })
        if (path === '/') return route.fulfill({
            contentType: 'text/html; charset=utf-8', body: '<div id="root"></div><output></output><script src="/fixture.js"></script>',
        })
        requests.push(path)
        if (path === '/api/backend/automations') {
            if (req.method() === 'GET') return route.fulfill({ json: { automations: [] } })
            const payload = req.postDataJSON()
            posts.push(payload)
            return route.fulfill({ json: { automation: { ...payload, id: 'check-1' } } })
        }
        if (path === '/api/backend/logs/search') return route.fulfill({ json: { rows: [{
            event_timestamp: new Date().toISOString(), normalized: { service: 'api', severity: 'high', message: 'hidden log text' },
        }] } })
        if (path === '/api/backend/vm/metrics/web-01') return route.fulfill({ json: [] })
        if (path === '/api/ai/workspace') return route.fulfill({ json: { workspace: { authStatus: 'ready', deployments: [] } } })
        return route.fulfill({ status: 503, json: {} })
    })
    await page.goto('https://operations.test/')
    await page.getByLabel('Service and VM').selectOption('run-1')
    await page.getByRole('button', { name: 'Collect evidence' }).click()
    await expect(page.locator('pre')).toContainText('Log metrics unavailable')
    await expect(page.locator('output')).toHaveText('')
    expect(requests).toContain('/api/backend/vm/metrics/web-01')
    await page.getByText('Send investigation to AI').click()
    await expect(page.locator('output')).toContainText('Investigate api on web-01')
    await expect(page.locator('output')).not.toContainText('hidden log text')
    expect(posts).toHaveLength(0)
    await page.getByText('Automatic recovery · Off').click()
    await page.getByText('Inspect recovery target').click()
    const enable = page.getByText('Enable for seven days')
    await expect(enable).toBeDisabled()
    expect(recovery).toEqual(['inspect'])
    await page.getByLabel('Type api@web-01').fill('api@web-01')
    await enable.click()
    await page.getByText('Disable recovery').click()
    await expect(page.getByText('Automatic recovery · Off')).toBeVisible()
    expect(recovery).toEqual(['inspect', 'enable', 'disable'])
    await page.getByText('Start recurring check').click()
    await expect(page.getByText('Run check now')).toBeVisible()
    expect(posts).toEqual([expect.objectContaining({
        intervalMinutes: 15, targetUrl: 'https://api.example.org/health', followRedirects: false, notifyOn: 'never',
    })])
    await expect(page.getByText('History and settings')).toHaveAttribute('href', '/automation/health?monitor=check-1')
})
