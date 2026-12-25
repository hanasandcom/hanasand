import { expect, test } from '@playwright/test'

const colors = {
    obsidian: 'rgb(241, 243, 238)',
    graphite: 'rgb(243, 245, 248)',
    light: 'rgb(36, 38, 42)',
}

test.use({ serviceWorkers: 'block' })

for (const shortcut of [false, true]) {
    test(`shared progress in ${shortcut ? 'Cmd+K' : 'full chat'}`, async ({ page }) => {
        test.setTimeout(90000)
        let emit: (type: string, fields?: Record<string, string>) => void = () => { throw Error('No turn') }
        let connected = false
        await page.routeWebSocket('**/client/ws/gpt*', socket => {
            connected = true
            socket.send(JSON.stringify({ type: 'snapshot', participants: 1, clients: [{ name: 'test', displayName: 'Test' }] }))
            socket.onMessage(raw => {
                const { type, conversationId, assistantMessageId } = JSON.parse(String(raw))
                if (type !== 'prompt_request') return
                emit = (event, fields) => socket.send(JSON.stringify({ type: event, conversationId, assistantMessageId, ...fields }))
                emit('prompt_started')
            })
        })
        await page.route('**/api/ti/search?*', route => route.fulfill({ json: { actors: [], target: null } }))
        await page.goto(shortcut ? '/' : '/ai')
        if (shortcut) {
            await expect(page.getByRole('button', { name: 'Open search', exact: true })).toBeVisible()
            await page.keyboard.press('Meta+k')
        } else {
            await expect.poll(() => connected, { timeout: 20000 }).toBe(true)
        }
        const field = shortcut ? page.getByRole('dialog').getByRole('combobox') : page.locator('textarea[aria-label="Message"]')
        await field.fill('Write a friendly greeting')
        if (shortcut) await expect(page.locator('svg[aria-label="Ask AI"]')).toBeVisible()
        else await expect(page.getByRole('button', { name: 'Send', exact: true })).toBeEnabled()
        await field.press('Enter')
        const assistant = page.locator('article[aria-label="Assistant"]').last()
        const status = assistant.getByRole('status')
        const timer = assistant.getByRole('timer')
        for (const text of ['Thinking', 'Working', 'Checking VM access']) {
            if (text === 'Working') emit('prompt_delta', { delta: 'Starting now' })
            if (text === 'Checking VM access') {
                emit('prompt_tool', { toolId: 'test', toolState: 'running', toolProgressLabel: '✨ Checking VM access' })
            }
            await expect(status).toHaveText(text, { timeout: 20000 })
            await expect(status.locator('svg')).toHaveCount(1)
            await expect(timer).toHaveText(/\d+s$/)
            for (const [theme, color] of Object.entries(colors)) {
                await page.evaluate(value => { document.documentElement.dataset.theme = value }, theme)
                await expect(status).toHaveCSS('color', color)
                await expect(timer).toHaveCSS('opacity', theme === 'light' ? '0.5' : '0.46')
                await expect(timer).toHaveCSS('mask-image', 'none')
                await expect(status).toHaveCSS('animation-duration', '1.6s')
                await expect(status).toHaveCSS('animation-timing-function', 'linear')
                await expect(status).toHaveCSS('mask-image', /linear-gradient/)
                const offsets = await status.evaluate(element => {
                    const [animation] = element.getAnimations()
                    animation.pause()
                    return [0, 800, 1599].map(time => {
                        animation.currentTime = time
                        return Math.round(parseFloat(getComputedStyle(element).getPropertyValue('--ai-progress-offset')))
                    })
                })
                expect(offsets).toEqual([-42, 29, 100])
            }
        }
        emit('prompt_complete', { content: 'Done' })
        await expect(assistant).toContainText('Done')
        await expect(timer).toHaveCount(0)
        await expect(status).toHaveCount(0)
    })
}
