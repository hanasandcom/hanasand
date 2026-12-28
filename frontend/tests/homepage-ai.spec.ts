import { expect, test } from '@playwright/test'

for (const width of [375, 1440]) {
    test(`homepage AI install and examples at ${width}px`, async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write'])
        await page.setViewportSize({ width, height: 900 })
        await page.emulateMedia({ reducedMotion: 'reduce' })
        await page.goto('/')
        const section = page.getByRole('region', { name: 'Hanasand AI', exact: true })
        if (width < 768) {
            await expect(section.getByRole('tab', { name: 'Install' })).toHaveAttribute('aria-selected', 'true')
            await expect(section.getByRole('textbox', { name: 'Ask Hanasand AI' })).toBeHidden()
            await expect(section.getByRole('group', { name: 'Browse examples' })).toBeInViewport()
        }
        await expect(section.getByRole('link', { name: 'Download the app' })).toHaveAttribute('href', '/download')
        await expect(section.getByRole('table', { name: 'VMs' })).toContainText('worker-02')
        await section.getByRole('button', { name: 'Hosts' }).click()
        await expect(section.getByRole('table', { name: 'Hosts' })).toContainText('bergen-01')
        await section.getByRole('button', { name: 'Subagents' }).click()
        await section.getByRole('button', { name: /Ingrid/ }).click()
        await expect(section.getByText(/Build #482/)).toBeVisible()
        await section.getByRole('button', { name: /Lars/ }).click()
        await expect(section.getByText(/rose from 18%/)).toBeVisible()
        const rail = section.getByRole('group', { name: 'Browse examples' })
        const visibleExamples = () => rail.evaluate(el => {
            const bounds = el.getBoundingClientRect()
            return Array.from(el.querySelectorAll('button')).filter(button => {
                const rect = button.getBoundingClientRect()
                return rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1
            }).length
        })
        await expect.poll(visibleExamples).toBe(3)
        for (let i = 0; i < 6; i++) await section.getByRole('button', { name: 'Next examples' }).click()
        await expect(section.getByRole('button', { name: 'Next examples' })).toHaveAttribute('title', 'Tests')
        await section.getByRole('button', { name: 'Next examples' }).click()
        await expect(rail.getByRole('button', { name: 'Tests' })).toBeInViewport()
        await section.getByRole('button', { name: 'Previous examples' }).click()
        for (const [name, result] of [['Bakery', 'HTTP 200 OK'], ['Tests', 'All three pickup tests passed.'], ['Logs', 'Found the anchor #menu']]) {
            await section.getByRole('button', { name, exact: true }).click()
            await expect(section.getByText(result)).toBeVisible()
            if (name === 'Bakery') {
                await section.getByRole('button', { name: 'View menu' }).click()
                await section.getByRole('button', { name: 'Add Butter croissant' }).click()
                await expect(section.getByText('Total · 42 kr')).toBeVisible()
                await section.getByRole('button', { name: 'Terminal', exact: true }).click()
                await expect(section.getByText('pm2 start npm --name bakery -- start')).toBeVisible()
                await section.getByRole('button', { name: 'Show preview' }).click()
            }
        }
        expect(await section.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
        await section.getByRole('button', { name: 'Copy' }).click()
        await expect(section.getByRole('button', { name: 'Copied' })).toBeVisible()
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('curl -fsSL https://hanasand.com/install.sh | sh')
        await section.getByRole('button', { name: 'Windows' }).click()
        await expect(section.getByText('irm https://hanasand.com/install.ps1 | iex')).toBeVisible()
        if (width < 768) {
            await section.getByRole('tab', { name: 'Chat' }).click()
            await expect(section.getByRole('button', { name: 'Windows' })).toBeHidden()
            await section.getByRole('textbox').fill('List my VMs')
            await section.getByRole('tab', { name: 'Chat' }).press('ArrowLeft')
            await expect(section.getByText('irm https://hanasand.com/install.ps1 | iex')).toBeVisible()
            await section.getByRole('tab', { name: 'Install' }).press('ArrowRight')
            await expect(section.getByRole('textbox')).toHaveValue('List my VMs')
            await section.getByRole('textbox').clear()
        }
        await section.getByRole('button', { name: 'Chat now' }).click()
        await expect(page.getByRole('dialog', { name: 'Hanasand AI command composer' })).toBeVisible()
    })
}

test('terminal types, pauses, runs two agents and loops', async ({ page }) => {
    test.setTimeout(130000)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    const terminal = page.getByRole('group', { name: 'Hanasand AI terminal examples' })
    await terminal.getByRole('button', { name: 'Pause animation' }).click()
    const progress = terminal.getByRole('progressbar')
    const pausedProgress = await progress.getAttribute('aria-valuenow')
    const paused = await terminal.innerText()
    await page.waitForTimeout(300)
    expect(await terminal.innerText()).toBe(paused)
    expect(await progress.getAttribute('aria-valuenow')).toBe(pausedProgress)
    await terminal.getByRole('button', { name: 'Play animation' }).click()
    await expect.poll(() => progress.getAttribute('aria-valuenow')).not.toBe(pausedProgress)
    await expect(terminal.getByText('list_my_vms()', { exact: true })).toBeVisible()
    await expect(terminal.getByText('list_hosts()', { exact: true })).toBeVisible({ timeout: 20000 })
    await expect(terminal.getByText('Working…')).toHaveCount(2, { timeout: 20000 })
    await expect(terminal.getByText('The CPU spike started when the build began.')).toBeVisible()
    await expect(terminal.getByText('Next.js project created')).toBeVisible({ timeout: 20000 })
    await expect(terminal.getByText('Service online on port 3000')).toBeVisible({ timeout: 20000 })
    await expect(terminal.getByText('HTTP 200 OK')).toBeVisible()
    await expect(terminal.getByText('Fjord Bakery')).toBeVisible()
    await expect(terminal.getByRole('button', { name: 'Bakery', exact: true })).toBeInViewport()
    await expect(terminal.getByText('All three pickup tests passed.')).toBeVisible({ timeout: 28000 })
    await expect(terminal.getByText(/Change the link to/)).toBeVisible({ timeout: 20000 })
    await expect(terminal.getByRole('table', { name: 'VMs' })).toBeVisible({ timeout: 12000 })
})

test('opening an agent only holds autoplay temporarily', async ({ page }) => {
    test.setTimeout(90000)
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await page.goto('/')
    const terminal = page.getByRole('group', { name: 'Hanasand AI terminal examples' })
    await expect(terminal.getByRole('button', { name: 'Pause animation' })).toBeVisible()
    await terminal.getByRole('button', { name: 'Subagents', exact: true }).click()
    await terminal.getByRole('button', { name: /Ingrid/ }).click()
    await expect(terminal.getByText(/Build #482/)).toBeVisible()
    await expect(terminal.getByRole('progressbar', { name: 'Bakery progress' })).toBeAttached({ timeout: 20000 })
})
