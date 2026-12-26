import { expect, test, type Page } from '@playwright/test'
import { checkPromptCreation, checkVmCreateLayout } from './vmCreateLayout'
import { mount } from './vmInventoryMount'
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

test('PureDarwin submits a custom desktop allocation without Linux setup', async ({ page }) => {
    const writes = await mount(page)
    await page.getByRole('button', { name: 'Create VM' }).click()
    const dialog = page.getByRole('dialog', { name: 'Create VM' })
    await dialog.getByLabel('VM name').fill('darwin-test')
    await dialog.getByRole('combobox', { name: 'Operating system' }).click()
    await dialog.getByRole('option', { name: /PureDarwin/ }).click()
    const picker = dialog.getByRole('combobox', { name: 'Resources' })
    await expect(picker).toContainText('Standard')
    await picker.click()
    await dialog.getByRole('option', { name: /Custom allocation/ }).click()
    await dialog.getByLabel('vCPU').fill('3')
    await dialog.getByLabel('Memory (GB)').fill('5')
    await dialog.getByLabel('Disk (GB)').fill('25')
    await expect(dialog.getByText(/Argon desktop/)).toBeVisible()
    await expect(dialog.getByRole('tab')).toHaveCount(0)
    await dialog.getByRole('button', { name: 'Create VM', exact: true }).click()
    await expect.poll(() => writes.length).toBe(1)
    expect(writes[0]).toMatchObject({ path: '/api/backend/vm', body: {
        os: 'puredarwin', services: [], resources: { cpu: '3', memory: '5GiB', disk: '25GiB' },
    } })
})
