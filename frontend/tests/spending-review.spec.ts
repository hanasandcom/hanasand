import { expect, test } from '@playwright/test'
import { registerFixtureBundle } from './fixtureBundle'

const fixture = registerFixtureBundle({
    entrypoint: 'tests/fixtures/spending-review.tsx',
    directoryPrefix: 'spending-review-',
    define: 'process.env={"NODE_ENV":"production"}',
})

test('pricing deep link previews commitments and preserves the limit on a failed save', async ({ page }) => {
    const attempts: unknown[] = []
    await page.route('https://billing.test/**', route => {
        const url = new URL(route.request().url())
        if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'application/javascript', body: fixture.bundle })
        if (url.pathname === '/subscription') return route.fulfill({
            contentType: 'text/html', body: '<div id="root"></div><script src="/fixture.js"></script>',
        })
        if (url.pathname !== '/api/billing/status' || url.search !== '?limit=1') return route.abort()
        attempts.push(route.request().postDataJSON())
        return route.fulfill({ status: attempts.length === 1 ? 503 : 200, json: {} })
    })
    await page.goto('https://billing.test/subscription#spending-limit')
    const input = page.getByLabel('Monthly spending limit in kroner')
    await input.fill('150')
    await expect(page.getByText(/31 kr per month would remain/)).toBeVisible()
    const save = page.getByRole('button', { name: 'Save', exact: true })
    await save.click()
    await expect(page.getByText(/Could not save your limit/)).toBeVisible()
    await expect(input).toHaveValue('150')
    await save.click()
    await expect(page).toHaveTitle('Reload requested')
    expect(attempts).toEqual([{ limit: 150 }, { limit: 150 }])
})
