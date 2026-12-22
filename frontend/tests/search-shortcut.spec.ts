import { expect, test } from '@playwright/test'

test.use({ serviceWorkers: 'block' })

test('search waits for actor matches, expands the same chat on turn two, and resets on close', async ({ page }) => {
    test.setTimeout(60000)
    const turns: string[] = []
    await page.routeWebSocket('**/client/ws/gpt*', socket => {
        socket.send(JSON.stringify({ type: 'snapshot', participants: 1, clients: [{ name: 'inspur', displayName: 'Test' }] }))
        socket.onMessage(raw => {
            const prompt = JSON.parse(String(raw))
            if (prompt.type !== 'prompt_request') return
            turns.push(prompt.conversationId)
            const { conversationId, assistantMessageId } = prompt
            socket.send(JSON.stringify({ type: 'prompt_started', conversationId, assistantMessageId }))
            socket.send(JSON.stringify({ type: 'prompt_complete', conversationId, assistantMessageId, content: 'Answer ' + turns.length }))
        })
    })
    await page.route('**/api/ti/search?*', route => route.fulfill({
        json: route.request().postDataJSON().query === 'apt29' ? { actors: [{ name: 'APT29' }] } : { actors: [] },
    }))
    const classified: string[] = []
    await page.route('**/api/ti/search?match=intent', route => {
        const { query } = route.request().postDataJSON()
        classified.push(query)
        return route.fulfill({ json: { target: query === 'look up threat actor gubbe' ? 'gubbe' : null } })
    })
    const hydrated = page.waitForRequest('**/api/status?summary=true')
    await page.goto('/')
    await hydrated
    const open = page.getByRole('button', { name: 'Open search', exact: true })
    await expect(open).toBeVisible()
    await expect(page.getByRole('button', { name: /Open Hanasand AI/ })).toHaveCount(0)
    await open.click()
    const dialog = page.getByRole('dialog').filter({ has: page.getByLabel('Close search') })
    const field = dialog.getByRole('combobox')
    const expand = dialog.getByLabel('Open fullscreen')
    await field.fill('pricing')
    await expect(dialog.getByRole('option').first()).toContainText(/pricing/i)
    await field.fill('apt29')
    await expect(dialog.getByRole('option').first()).toContainText(/apt29/i)
    await field.fill('Write a friendly greeting')
    await expect(dialog.locator('svg[aria-label="Ask AI"]')).toBeVisible()
    await field.press('Enter')
    await expect(dialog.getByText('Answer 1', { exact: true })).toBeVisible({ timeout: 20000 })
    await expect(expand).toBeVisible()
    const composer = dialog.locator('textarea[aria-label="Message"]')
    await composer.fill('Make it shorter please')
    await composer.press('Enter')
    await expect(dialog.getByText('Answer 2', { exact: true })).toBeVisible()
    await expect(expand).toHaveCount(0)
    expect(turns).toEqual([turns[0], turns[0]])
    await page.keyboard.press('Escape')
    await page.keyboard.press('Meta+k')
    await field.fill('Write a haiku about clouds')
    await field.press('Enter')
    await expect(dialog.getByText('Answer 3', { exact: true })).toBeVisible()
    expect(turns[2]).not.toBe(turns[0])
    await expect(expand).toBeVisible()
    await expand.click()
    await expect(dialog.getByText('Answer 3', { exact: true })).toBeVisible()
    await dialog.getByLabel('Close search').click()
    await page.keyboard.press('Control+k')
    await field.fill('Keep this draft')
    await expand.click()
    await expect(composer).toHaveValue('Keep this draft')
    expect(turns).toHaveLength(3)
    await page.keyboard.press('Escape')
    await open.click()
    expect(classified).toEqual(['Write a friendly greeting', 'Make it shorter please', 'Write a haiku about clouds'])
    await field.fill('look up threat actor gubbe')
    await field.press('Enter')
    await expect(page).toHaveURL(/\/ti\/gubbe$/, { timeout: 15000 })
    expect(turns).toHaveLength(3)
})

for (const [query, slug, expanded] of [
    ['apt29', 'apt29', false],
    ['CVE-2024-3094', 'cve-2024-3094', true],
    ['Cozy Bear', 'cozy%20bear', true],
    ['Microsoft', 'microsoft', false],
    ['Example AG', 'example%20ag', true],
] as const) {
    test('direct intelligence navigation without a prompt for ' + query, async ({ page }) => {
        let prompts = 0
        await page.routeWebSocket('**/client/ws/gpt*', socket => {
            socket.send(JSON.stringify({ type: 'snapshot', participants: 1, clients: [{ name: 'inspur', displayName: 'Test' }] }))
            socket.onMessage(raw => { if (JSON.parse(String(raw)).type === 'prompt_request') prompts++ })
        })
        await page.route('**/api/ti/search?match=actor', route => route.fulfill({
            json: { actors: query === 'Cozy Bear' ? [{ name: 'cozy bear' }] : [] },
        }))
        await page.route('**/api/ti/search?match=intent', route => route.fulfill({
            json: { target: ['Microsoft', 'Example AG'].includes(query) ? query : null },
        }))
        const hydrated = page.waitForRequest('**/api/status?summary=true')
        await page.goto('/')
        await hydrated
        await page.keyboard.press('Meta+k')
        if (expanded) await page.getByLabel('Open fullscreen', { exact: true }).click()
        const input = page.getByRole('dialog').locator(expanded ? 'textarea[aria-label="Message"]' : 'input[role="combobox"]')
        await input.fill(query)
        await input.press('Enter')
        await expect(page).toHaveURL(new RegExp('/ti/' + slug + '$'), { timeout: 15000 })
        expect(prompts).toBe(0)
    })
}
