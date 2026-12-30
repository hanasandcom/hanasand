import { expect, test } from '@playwright/test'
import { registerFixtureBundle } from './fixtureBundle'

const fixture = registerFixtureBundle({
    entrypoint: 'tests/fixtures/service-console.tsx', directoryPrefix: 'service-console-', define: 'process.env={"NODE_ENV":"production"}',
})

test('incident reports use counters, verification is explicit, and schedules require authorization', async ({ page }) => {
    const actions: string[] = []
    const history: string[] = []
    let report: Record<string, unknown> | undefined
    let status = 'active'
    const at = new Date().toISOString()
    await page.route('https://console.test/**', route => {
        const req = route.request()
        const url = new URL(req.url())
        const path = url.pathname.replace('/api/backend', '')
        const json = (body: object) => route.fulfill({ json: body })
        if (path === '/') return route.fulfill({ contentType: 'text/html; charset=utf-8', body: '<div id="root"></div><script src="/test.js"></script>' })
        if (path === '/test.js') return route.fulfill({ contentType: 'application/javascript; charset=utf-8', body: fixture.bundle })
        if (path === '/vm/web-01/public-services') return json({ hostname:'web-01.hanasand.com',services:[] })
        if (path === '/vm/metrics/web-01') return json([{ name:'web-01',created_at:at,cpu_usage_percent:42 }])
        if (path === '/service-console') return json({ active: 2, recovery: [], scaling: [], backup: [],
            permissions: [{ id: 'a', organization: 'Shared', editable: true }, { id: 'b', organization: 'Other', editable: false }] })
        if (path === '/service-console/history') {
            history.push(url.searchParams.get('q') || '')
            return json({ rows: [{ id: '1', ref: 'a', at, name: 'Failed run', status: 'failed', kind: 'monitor' }], more: false })
        }
        if (path === '/automations') return json({ automations: ['a', 'b'].map(id => ({
            id, status, updatedAt: at, name: 'Job ' + id, organizationId: id, lastStatus: 'failed',
        })) })
        if (path === '/ai/release-controls') return json({ releases: [], watches: [], rollbacks: [{
            id: 'r', service: 'api', vm: 'web-01', state: 'armed', expires: at, deployment: 'run-1', updated_at: at,
        }] })
        if (path === '/ai/git-deployments') return json({ previews: [] })
        if (path === '/logs/search') return json({ rows: [{
            event_timestamp: at, normalized: { severity: 'high', service: 'api', message: 'sensitive log payload' },
        }] })
        if (req.method() === 'POST') actions.push(path)
        if (path === '/service-console/automation/a') {
            status = req.postDataJSON().status
            return json({ ok: true })
        }
        if (path === '/service-console/run-1/investigate') {
            report = req.postDataJSON()
            return json({ report: 'Proposed fix for review', signals: { resources: { samples: 3 }, launches: [] }, capturedAt: at })
        }
        if (path === '/service-console/run-1/verify') return json({ state: 'healthy', checkedAt: at, streak: 0, restarts: 0 })
        return json({})
    })
    await page.goto('https://console.test/')
    await expect(page.getByText('Other · Read only', { exact: false })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toHaveCount(1)
    await expect(page.getByText('Automatic rollback · armed', { exact: false })).toBeVisible()
    await expect(page.getByText('CPU 42%')).toBeVisible()
    await expect(page.getByText('web-01.hanasand.com')).toBeVisible()
    expect(actions).toHaveLength(0)
    page.on('dialog', dialog => dialog.accept())
    await page.getByRole('button', { name: 'Pause', exact: true }).click()
    await page.getByRole('button', { name: 'Resume', exact: true }).click()
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible()
    await page.getByText('Execution history · Last 30 days').click()
    await page.getByLabel('Search execution history').fill('Failed')
    await page.getByRole('button', { name: 'Search', exact: true }).click()
    await expect.poll(() => history.at(-1)).toBe('Failed')
    await page.getByText('Generate AI report').click()
    await expect(page.getByText('Proposed fix for review')).toBeVisible()
    expect(report?.severe).toBe(1)
    expect(JSON.stringify(report)).not.toContain('sensitive')
    await page.getByText('Verify live service').click()
    await expect(page.getByText('Container health check passed.', { exact: false })).toBeVisible()
    expect(actions).toEqual(['/service-console/automation/a', '/service-console/automation/a',
        '/service-console/run-1/investigate', '/service-console/run-1/verify'])
})
