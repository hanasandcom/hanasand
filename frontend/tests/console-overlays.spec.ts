import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import { registerFixtureBundle } from './fixtureBundle'

const fixture = registerFixtureBundle({
    entrypoint: 'tests/fixtures/console-overlays.tsx',
    directoryPrefix: 'vm-overlays-',
    define: 'process.env={"NODE_ENV":"production"}',
})

test('restart output follows the bottom and the ready notice counts down after dismissal', async ({ page }) => {
    const from = path.resolve('src/app/globals.css')
    const { css } = await postcss([tailwind()]).process(readFileSync(from, 'utf8'), { from })
    await page.setContent('<div id="root"></div>')
    await page.addStyleTag({ content: css })
    await page.addScriptTag({ content: fixture.bundle })
    const log = page.getByLabel('VM restart log')
    await expect(log).toContainText('finished')
    const trash = page.getByRole('button', { name: /scheduled for deletion/ })
    await expect(trash).toHaveText('15 scheduled for deletion')
    expect(await log.evaluate(el => el.scrollTop > 0)).toBe(true)
    await page.getByText('Show log').click()
    expect(await log.evaluate(el => el.clientHeight > innerHeight * 0.75 && el.scrollTop > 0
        && el.scrollHeight - el.scrollTop - el.clientHeight < 2)).toBe(true)
    await page.getByRole('button', { name: 'Close restart log' }).click()
    await expect(log).toBeVisible()
    await page.getByText('Connected').click()
    await expect(log).toHaveCount(0)
    await expect(page.getByRole('status')).toContainText('VM ready')
    await expect.poll(() => trash.textContent(), { intervals: [50] }).toMatch(/^15 scheduled.{0,8}$/)
    await expect(trash).toHaveText('')
    await expect(trash.locator('svg')).toBeVisible()
    await expect(page.getByRole('status')).toHaveCount(0, { timeout: 7500 })
})
