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
    await page.getByText('Show log').click()
    const log = page.getByLabel('VM restart log')
    await expect(log).toContainText('finished')
    expect(await log.evaluate(el => el.clientHeight > innerHeight * 0.75 && el.scrollTop > 0
        && el.scrollHeight - el.scrollTop - el.clientHeight < 2)).toBe(true)
    await page.getByRole('button', { name: 'Close restart log' }).click()
    await expect(page.getByRole('status')).toContainText('VM ready')
    await expect(page.getByRole('status')).toHaveCount(0, { timeout: 7500 })
})
