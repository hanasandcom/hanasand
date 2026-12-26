import { readFileSync } from 'node:fs'
import path from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
import { checkPromptCreation, checkVmCreateLayout } from './vmCreateLayout'
import { registerFixtureBundle } from './fixtureBundle'

const fixture = registerFixtureBundle({
    entrypoint: 'tests/fixtures/vm-compact-inventory.tsx',
    directoryPrefix: 'vm-compact-inventory-',
    define: 'process.env={"NODE_ENV":"production","NEXT_PUBLIC_API":"https://api.invalid/api"}',
})
let css: string
test.beforeAll(async () => {
    const from = path.resolve('src/app/globals.css')
    css = (await postcss([tailwind()]).process(readFileSync(from, 'utf8'), { from })).css
})

async function mount(page: Page, status = 'RUNNING', failOnce?: string, missing = false) {
    const writes: { method: string, path: string, body: unknown }[] = []
    const rows = ['alpha', 'beta', 'unselected-development-instance-with-a-very-long-name'].map((name, index) => ({
        instance_missing: missing && index === 1,
        name, status, display_name: name, owner: 'fixture', access_users: [], organization_id: null,
        can_manage: true, can_rename: true, can_delete: true, limits_cpu: '2', limits_memory: '4GB',
        primary_host: 'inspur', config_image_os: 'Ubuntu', config_image_version: '24.04',
        device_eth0_ipv4_address: '192.0.2.' + (index + 1), last_checked: '2026-09-13T12:00:00Z',
    }))
    if (missing) rows.push({ ...rows[1], name: 'gamma', display_name: 'gamma' })
    page.on('pageerror', error => { throw error })
    await page.route('**/*', route => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin !== 'http://inventory.test') return route.abort()
        const path = url.pathname
        if (path === '/') return route.fulfill({ contentType: 'text/html', body: [
            '<!DOCTYPE html><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">',
            '<link rel="stylesheet" href="/style.css"><main class="min-h-screen bg-ui-canvas p-3" id="root"></main>',
            '<script type="application/json" id="inventory">' + JSON.stringify(rows) + '</script>',
            '<script src="/fixture.js"></script>',
        ].join('') })
        if (path === '/style.css') return route.fulfill({ contentType: 'text/css', body: css })
        if (path === '/fixture.js') return route.fulfill({ contentType: 'application/javascript', body: fixture.bundle })
        if (path === '/api/backend/vms/fixture') return route.fulfill({ json: rows })
        if (path === '/api/organizations') return route.fulfill({ json: { organizations: [] } })
        if (request.method() !== 'GET') {
            const body = request.postDataJSON()
            writes.push({ method: request.method(), path, body })
            if (path === failOnce) {
                failOnce = undefined
                return route.fulfill({ status: 503, json: { error: 'Host unavailable' } })
            }
            const row = rows.find(vm => path.split('/')[4] === vm.name)
            if (row && path.endsWith('/display-name')) row.display_name = body.displayName
            return route.fulfill({ json: { ok: true, vm: row, displayName: row?.display_name } })
        }
        return route.fulfill({ json: [] })
    })
    await page.goto('http://inventory.test/')
    return writes
}
test('prompt creation with and without a name', async ({ page }) => checkPromptCreation(page, mount))
test('compact VM creation and rotating prompts', async ({ page }) => checkVmCreateLayout(page, mount))
const select = (page: Page, name: string) => page.getByRole('checkbox', { name: 'Select ' + name, exact: true })
test('selection and row menus fit phone and desktop widths without hover', async ({ page }, testInfo) => {
    const writes = await mount(page)
    for (const width of [375, 1280]) {
        await page.setViewportSize({ width, height: 850 })
        const first = select(page, 'alpha')
        const menu = page.getByRole('button', { name: 'More actions for alpha' })
        await expect(first).toBeInViewport()
        await expect(menu).toBeInViewport()
        await first.check()
        await expect(first).toBeChecked()
        await expect(select(page, 'beta')).not.toBeChecked()
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
        await expect(page.getByText('1 selected')).toBeVisible()
        const longRow = page.getByRole('article').filter({ hasText: 'unselected-development-instance' })
        const dot = await longRow.getByRole('img', { name: 'Running' }).boundingBox()
        const heading = await longRow.getByRole('heading').boundingBox()
        if (!dot || !heading) throw new Error('Missing VM status or name.')
        expect(Math.abs(dot.y + dot.height / 2 - heading.y - heading.height / 2)).toBeLessThan(2)
        await page.screenshot({ path: testInfo.outputPath('inventory-' + width + '.png') })
        await first.uncheck()
    }
    expect(writes).toEqual([])
})

for (const action of ['Start', 'Stop', 'Restart', 'Delete']) {
    test(action + ' confirms and targets only selected VMs', async ({ page }) => {
        const writes = await mount(page, action === 'Start' ? 'STOPPED' : 'RUNNING')
        await select(page, 'alpha').check()
        await select(page, 'beta').check()
        await page.getByRole('button', { name: action, exact: true }).click()
        const dialog = page.getByRole('dialog')
        const submit = dialog.getByRole('button', { name: action, exact: true })
        await expect(dialog).toBeVisible()
        if (action === 'Delete') {
            await dialog.getByRole('textbox').fill('DELETE 1')
            await expect(submit).toBeDisabled()
            await dialog.getByRole('textbox').fill('DELETE 2')
        }
        expect(writes).toEqual([])
        await submit.click()
        await expect(dialog).toBeHidden()
        if (action === 'Delete') {
            for (const write of writes) expect(write.body).toEqual({ confirmation: write.path.split('/').pop() })
        }
        const suffix = action === 'Delete' ? '' : '/' + action.toLowerCase()
        const method = action === 'Delete' ? 'DELETE' : 'POST'
        expect(writes.map(write => write.method + ' ' + write.path).sort())
            .toEqual(['alpha', 'beta'].map(id => method + ' /api/backend/vm/' + id + suffix))
    })
}

test('rename sends the new display name to the original VM and updates the list', async ({ page }) => {
    const writes = await mount(page)
    await page.getByRole('button', { name: 'More actions for alpha' }).click()
    await page.getByRole('button', { name: 'Rename', exact: true }).click()
    await page.getByLabel('Display name').fill('Project-preview')
    await page.getByRole('button', { name: 'Save', exact: true }).click()
    await expect(page.getByText('Project-preview', { exact: true })).toBeVisible()
    expect(writes).toEqual([{ method: 'PUT', path: '/api/backend/vm/alpha/display-name', body: { displayName: 'Project-preview' } }])
})

test('partial failure retains only the failed VM for an explicit retry', async ({ page }) => {
    const writes = await mount(page, 'RUNNING', '/api/backend/vm/beta/restart')
    await select(page, 'alpha').check()
    await select(page, 'beta').check()
    async function restart() {
        await page.getByRole('button', { name: 'Restart', exact: true }).click()
        const dialog = page.getByRole('dialog')
        await dialog.getByRole('button', { name: 'Restart', exact: true }).click()
        await expect(dialog).toBeHidden()
    }
    await restart()
    await expect(page.getByRole('alert').filter({ hasText: 'Host unavailable' })).toContainText('beta')
    await expect(select(page, 'alpha')).not.toBeChecked()
    await expect(select(page, 'beta')).toBeChecked()
    expect(writes).toHaveLength(2)
    await restart()
    expect(writes).toHaveLength(3)
    expect(writes[2].path).toBe('/api/backend/vm/beta/restart')
    await expect(select(page, 'beta')).not.toBeChecked()
    await expect(page.getByText(/Host unavailable/)).toHaveCount(0)
})

test('absent records remain reviewable and stay out of the power controls and group selection', async ({ page }) => {
    const writes = await mount(page, 'RUNNING', undefined, true)
    await page.getByRole('checkbox', { name: 'Select all visible VMs' }).check()
    await expect(page.getByText('2 selected')).toBeVisible()
    await page.getByRole('heading', { name: /Virtual machines missing on host 2/ }).getByRole('button').click()
    expect(await page.locator('section:has(h2) > article').evaluateAll(rows =>
        rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().bottom)).toBeGreaterThan(0)
    await expect(page.getByRole('heading', { name: 'beta' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Stop beta' })).toHaveCount(0)
    await expect(select(page, 'beta')).toHaveCount(0)
    expect(writes).toEqual([])
})

for (const status of ['RUNNING', 'STOPPED', 'OFFLINE']) {
    test('selection only offers applicable power actions for ' + status, async ({ page }) => {
        const writes = await mount(page, status)
        await select(page, 'alpha').check()
        await select(page, 'beta').check()
        for (const name of ['Start', 'Stop', 'Restart']) {
            const shown = (name === 'Start') === (status !== 'RUNNING')
            await expect(page.getByRole('button', { name, exact: true })).toHaveCount(shown ? 1 : 0)
            await expect(page.getByRole('button', { name: name + ' alpha', exact: true })).toHaveCount(shown ? 1 : 0)
        }
        expect(writes).toEqual([])
    })
}

for (const [action, status] of [['Switch OS', 'RUNNING'], ['Duplicate', 'RUNNING'], ['Duplicate', 'STOPPED']]) {
    test(action + ' on ' + status + ' sends only a scoped transfer request', async ({ page }) => {
        const writes = await mount(page, status)
        await page.getByRole('button', { name: 'More actions for alpha' }).click()
        await page.getByRole('button', { name: action }).click()
        const modal = page.getByRole('dialog', { name: action })
        const submit = modal.getByRole('button', { name: action })
        const switching = action === 'Switch OS'
        if (switching) {
            await expect(submit).toBeDisabled()
            await modal.getByRole('combobox', { name: 'Operating system' }).click()
            await modal.getByRole('option', { name: /Debian 13/ }).click()
            await expect(submit).toBeDisabled()
            await modal.getByLabel(/Type alpha/).fill('alpha')
        } else {
            await expect(modal.getByText(/entire system disk/)).toBeVisible()
            await expect(modal.getByRole('combobox')).toHaveCount(0)
        }
        expect(writes).toEqual([])
        await submit.click()
        await expect.poll(() => writes.length).toBe(1)
        expect(writes[0]).toMatchObject({ method: 'POST', path: '/api/backend/vm/alpha/transfer',
            body: switching ? { name: 'alpha-new', mode: 'switch', os: 'debian-13' } : { name: 'alpha-copy', mode: 'duplicate' } })
        if (!switching) expect(writes[0].body).toEqual({ name: 'alpha-copy', mode: 'duplicate' })
    })
}

test('PureDarwin submits the tested desktop allocation without Linux setup', async ({ page }) => {
    const writes = await mount(page)
    await page.getByRole('button', { name: 'Create VM' }).click()
    const dialog = page.getByRole('dialog', { name: 'Create VM' })
    await dialog.getByLabel('VM name').fill('darwin-test')
    await dialog.getByRole('combobox', { name: 'Operating system' }).click()
    await dialog.getByRole('option', { name: /PureDarwin/ }).click()
    await expect(dialog.getByText(/Argon desktop/)).toBeVisible()
    await expect(dialog.getByRole('tab')).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Create VM', exact: true }).click()
    await expect.poll(() => writes.length).toBe(1)
    expect(writes[0]).toMatchObject({ path: '/api/backend/vm', body: {
        os: 'puredarwin', services: [], resources: { cpu: '1', memory: '4GiB', disk: '20GiB' },
    } })
})
