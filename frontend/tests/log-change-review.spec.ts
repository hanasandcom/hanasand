import { expect, test } from '@playwright/test'
import { event, openLogs, result } from './fixtures/logs-browser'

test.use({ timezoneId: 'UTC' })
test('log comparison passes only aggregate evidence to a review draft', async ({ page }) => {
    const rows = ['11:59', '12:00'].map((time, i) => ({
        ...event(time), event_timestamp: '2026-09-19T' + time + ':00Z',
        normalized: { ...event().normalized, http: { status_code: i ? 200 : 502 } },
    }))
    await page.route('**/api/backend/logs/search?*', route => route.fulfill({
        json: { ...result(rows), generated_at: '2026-09-19T12:06:00Z' },
    }))
    await openLogs(page, '/logs/search?service=audit')
    await page.evaluate(() => window.addEventListener('hanasand:investigate', e => {
        document.body.dataset.review = (e as CustomEvent).detail
    }))
    await page.getByText('Compare logs before and after a change').click()
    await page.getByLabel('Change time (local)').fill('2026-09-19T12:00')
    await expect(page.getByText(/Before: .*1\/1 HTTP 5xx/)).toBeVisible()
    await expect(page.getByText(/After: .*0\/1 HTTP 5xx/)).toBeVisible()
    await page.getByRole('button', { name: 'Review comparison with AI' }).click()
    const draft = await page.locator('body').getAttribute('data-review')
    expect(draft).toContain('read-only')
    expect(draft).not.toMatch(/whoami|inspur|Process executed/)
})
