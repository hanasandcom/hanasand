import { expect, type Page } from '@playwright/test'

export async function checkVmCreateLayout(page: Page, mount: (page: Page) => Promise<unknown[]>) {
    await page.clock.install()
    const writes = await mount(page)
    await page.getByRole('button', { name: 'Create VM' }).click()
    const prompt = page.getByLabel('Describe what you want to build')
    const submit = page.getByRole('button', { name: 'Create VM', exact: true })
    for (const width of [1280, 375]) {
        await page.setViewportSize({ width, height: 820 })
        await expect(submit).toBeVisible()
        const box = await submit.boundingBox()
        const input = await prompt.boundingBox()
        if (!box || !input) throw new Error('Missing VM form controls')
        expect(box.width).toBeLessThan(160)
        expect(box.width).toBeLessThan(input.width)
        expect(box.x + box.width).toBeLessThanOrEqual(width)
    }
    const os = page.getByRole('combobox', { name: 'Operating system' })
    const info = page.getByRole('button', { name: 'Show operating system descriptions' })
    await os.click()
    const list = page.getByRole('listbox', { name: 'Operating systems' })
    await expect(list).toBeVisible()
    await expect(list).not.toContainText('Choose an image')
    await expect(list).not.toContainText('Graphical desktop')
    await info.click()
    await expect(list).toContainText('Graphical desktop · 8 GB RAM and 40 GB disk')
    await expect(list).not.toContainText('SSH')
    await info.click()
    await expect(list).not.toContainText('Graphical desktop')
    await os.click()
    const tabs = page.getByRole('tablist', { name: 'Service categories' })
    await expect(tabs.getByRole('tab')).toHaveCount(4)
    const dialog = page.getByRole('dialog', { name: 'Create VM' })
    await expect(dialog).toBeVisible()
    expect(await dialog.evaluate(element => element.matches(':modal'))).toBe(true)
    await expect(dialog.getByRole('tabpanel')).toHaveCount(0)
    const dev = tabs.getByRole('tab', { name: /Development/ })
    await dev.click()
    const first = page.getByRole('tabpanel').getByRole('checkbox').first()
    await first.check()
    await dev.click()
    await expect(dialog.getByRole('tabpanel')).toHaveCount(0)
    await dev.click()
    await expect(first).toBeChecked()
    await dev.press('ArrowRight')
    await expect(tabs.getByRole('tab', { name: 'Data' })).toBeFocused()
    await tabs.getByRole('tab', { name: 'Game servers' }).click()
    await expect(page.getByRole('tabpanel')).toContainText('Minecraft')
    await dev.click()
    await expect(first).toBeChecked()
    await first.uncheck()
    const initial = await prompt.getAttribute('placeholder')
    await page.clock.fastForward(4100)
    await expect(prompt).not.toHaveAttribute('placeholder', initial!)
    await prompt.focus()
    const current = await prompt.getAttribute('placeholder')
    await page.clock.fastForward(4100)
    await expect(prompt).toHaveAttribute('placeholder', current!)
    await prompt.fill('My project')
    await page.clock.fastForward(4100)
    await expect(prompt).toHaveValue('My project')
    await page.keyboard.press('Escape')
    await expect(dialog).not.toBeVisible()
    await page.getByRole('button', { name: 'Create VM' }).click()
    await expect(dialog.getByRole('tabpanel')).toHaveCount(0)
    await expect(prompt).toHaveValue('My project')
    await dialog.getByRole('button', { name: 'Close VM creation controls' }).click()
    await expect(dialog).not.toBeVisible()
    expect(writes).toEqual([])
}

export async function checkPromptCreation(page: Page, mount: (page: Page) => Promise<unknown[]>) {
    await mount(page)
    const requests: unknown[] = []
    await page.route('**/api/backend/vm/setup-plan', route => route.fulfill({ json: {
        suggestedName: 'workbench', os: 'ubuntu-24.04-desktop', services: ['codex-cli', 'codex-desktop'],
        summary: 'Set up Codex.', packages: [], skippedHanasand: true,
    } }))
    await page.route('**/api/backend/vm', route => {
        requests.push(route.request().postDataJSON())
        return route.fulfill({ status: 201, json: { name: route.request().postDataJSON().name } })
    })
    for (const name of ['', 'existing']) {
        await page.getByRole('button', { name: 'Create VM' }).click()
        if (name) await page.getByLabel('VM name', { exact: true }).fill(name)
        const prompt = page.getByLabel('Describe what you want to build')
        await prompt.fill('Ubuntu Desktop with Codex and Hanasand Desktop')
        await prompt.press('Enter')
        if (!name) {
            const field = page.getByLabel('What should we call this VM?')
            await expect(field).toHaveValue('workbench')
            expect(requests).toEqual([])
            await field.fill('editor')
            await field.press('Enter')
        }
        const notice = page.getByRole('dialog', { name: 'Installation notice' })
        await expect(notice).toContainText('The Linux release isn’t ready yet.')
        await notice.getByRole('button', { name: 'OK' }).click()
        await expect(page.getByRole('dialog')).not.toBeVisible()
        expect(requests.at(-1)).toMatchObject({
            name: name || 'editor', os: 'ubuntu-24.04-desktop', resources: { memory: '8GiB', disk: '40GiB' },
            services: ['codex-cli', 'codex-desktop'],
        })
    }
    expect(requests).toHaveLength(2)
}
