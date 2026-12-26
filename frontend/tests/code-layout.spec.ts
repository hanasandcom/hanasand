import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test } from '@playwright/test'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import { registerFixtureBundle } from './fixtureBundle'

const fixture = registerFixtureBundle({
    entrypoint: 'tests/fixtures/code-layout.tsx',
    directoryPrefix: 'code-layout-',
    define: 'process.env={"NODE_ENV":"production"}',
})
test('Code workspace keeps source and controls usable at narrow and wide widths', async ({ page }) => {
    const from = path.resolve('src/app/globals.css')
    const css = (await postcss([tailwind()]).process(readFileSync(from, 'utf8'), { from })).css
        + ['workspace', 'codeReview'].map(name => readFileSync('src/app/thesis/' + name + '.css', 'utf8')).join('\n')
    const nodes = ['.vscode/extensions.json', '.vscode/settings.json', 'bunfig.toml', 'CodeInventory.Dockerfile',
        'Dockerfile', 'Dockerfile.dockerignore', 'docs/studio-reviewed-models.md', 'entrypoint.sh', 'eslint.config.mjs',
        'next.config.js', 'package.json', 'src/components/profile/very-long-directory-name/vmOperatingSystemPicker.tsx']
        .map(file => ({ id: file, title: 'frontend/' + file, file: 'frontend/' + file, kind: 'frontend', changedAtCommit: '9669d2ba58d9' }))
    await page.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body:
            '<!doctype html><meta charset="utf-8"><style>' + css + '</style><main class="min-h-screen bg-ui-canvas" id="root"></main><script src="/fixture.js"></script>' })
        if (url.pathname === '/fixture.js') return route.fulfill({ contentType: 'application/javascript', body: fixture.bundle })
        const id = url.searchParams.get('id')
        return route.fulfill({ json: id ? { item: { content: JSON.stringify({ recommendations: ['ms-python.python', 'ms-python.vscode-pylance'] }, null, 2) }, history: [] } : { nodes } })
    })
    page.on('pageerror', error => { throw error })
    await page.goto('http://code.test/')
    await expect(page.locator('.code-detail pre')).toContainText('recommendations')
    for (const width of [1250, 820, 390, 320]) {
        await page.setViewportSize({ width, height: 800 })
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        await page.screenshot({ path: test.info().outputPath('code-' + width + '.png') })
    }
    const tools = page.locator('.thesis-document-actions')
    for (const name of ['Edit page with images and timelines', 'Sheet settings']) {
        const control = tools.getByRole('button', { name })
        await control.focus()
        await expect(control).toBeInViewport()
    }
    const files = page.getByRole('complementary')
    await files.evaluate(element => { element.scrollTop = 40 })
    expect(await files.evaluate(element => element.scrollTop)).toBeGreaterThan(0)
    await page.getByLabel('Search code inventory').fill('vmOperating')
    await expect(page.locator('.code-detail h3')).toContainText('vmOperatingSystemPicker')
    await page.getByRole('button', { name: 'Review status: Not reviewed' }).click()
    await expect(page.getByRole('region', { name: 'Review history' })).toBeVisible()
})
