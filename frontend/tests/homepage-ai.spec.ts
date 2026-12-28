import { expect, test } from '@playwright/test'

for (const width of [375, 1440]) {
    test(`homepage AI install and examples at ${width}px`, async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'])
        await page.setViewportSize({ width, height: 900 })
        await page.goto('/')
        const section = page.getByRole('region', { name: 'Hanasand AI', exact: true })
        await expect(section.getByRole('link', { name: 'Download the app' })).toHaveAttribute('href', '/download')
        await expect(section.getByRole('table', { name: 'VMs' })).toContainText('worker-02')
        await section.getByRole('button', { name: 'Hosts' }).click()
        await expect(section.getByRole('table', { name: 'Hosts' })).toContainText('bergen-01')
        await section.getByRole('button', { name: 'Subagents' }).click()
        await expect(section.getByText('Agent 2')).toBeVisible()
        expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
        await section.getByRole('button', { name: 'Copy' }).click()
        await expect(section.getByText('Copied')).toBeVisible()
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('curl -fsSL https://hanasand.com/install.sh | sh')
    })
}
