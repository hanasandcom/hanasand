import { expect, test } from '@playwright/test'
import { registerFixtureBundle } from './fixtureBundle'

const fixture = registerFixtureBundle({
    entrypoint: 'tests/fixtures/ai-chat-session.tsx', directoryPrefix: 'ai-session-', define: 'process.env.NODE_ENV="production"',
})
test.beforeEach(async ({ page }) => {
    await page.route('https://chat.test/', route => route.fulfill({
        contentType: 'text/html', body: '<div id="root"></div><script>window.process={env:{}}</script><script src="/fixture.js"></script>',
    }))
    await page.route('https://chat.test/fixture.js', route => route.fulfill({ contentType: 'application/javascript', body: fixture.bundle }))
})
test('waits for workspace resolution and connects guests without account verification', async ({ page }) => {
    const sockets: string[] = []
    await page.routeWebSocket('**/client/ws/gpt**', socket => { sockets.push(socket.url()) })
    await page.clock.install()
    await page.goto('https://chat.test/')
    await expect(page.getByText('Guest')).toBeVisible()
    await page.clock.fastForward(13000)
    await expect(page.getByText('Reconnecting…')).toHaveCount(0)
    expect(sockets).toHaveLength(0)
    await page.getByText('Guest').click()
    await expect(page.getByText('Connected')).toBeVisible()
    expect(sockets).toHaveLength(1)
    expect(new URL(sockets[0]).searchParams.get('guest')).toBe('1')
})
test('failed proof refreshes the session and retries verification before becoming connected', async ({ page }) => {
    await page.context().addCookies(['id', 'access_token'].map(name => ({ name, value: 'fixture', url: 'https://chat.test/' })))
    let attempts = 0
    let refreshProof = ''
    let validations = 0
    await page.routeWebSocket('**/client/ws/gpt**', socket => {
        attempts++
        socket.onMessage(raw => {
            expect(JSON.parse(String(raw)).type).toBe('auth')
            socket.send(JSON.stringify({ type: 'auth_ok' }))
        })
    })
    await page.route('**/auth/token/fixture', route => {
        refreshProof = route.request().headers().dpop || ''
        if (++validations === 1) return route.fulfill({ status: 401, body: '' })
        return route.fulfill({ json: { id: 'fixture', token: 'renewed' } })
    })
    await page.goto('https://chat.test/')
    await page.evaluate(() => {
        let calls = 0
        Object.assign(window, { hanasandDeviceProofReady: Promise.resolve({ create: async () => {
            if (!calls++) throw Error('initialization delayed')
            return { proof: 'fixture' }
        } }) })
    })
    await page.getByText('Account').click()
    await expect(page.getByText('Connected')).toBeVisible({ timeout: 12000 })
    expect(attempts).toBe(2)
    expect(validations).toBe(2)
    expect(refreshProof).toBe('fixture')
})

test('checks an expired session after repeated unauthenticated socket closes', async ({ page }) => {
    await page.context().addCookies(['id', 'access_token'].map(name => ({ name, value: 'fixture', url: 'https://chat.test/' })))
    let attempts = 0
    let proofHeader = ''
    await page.routeWebSocket('**/client/ws/gpt**', socket => { attempts++; socket.close() })
    await page.route('https://identity.hanasand.com/api/auth/token/fixture', route => {
        proofHeader = route.request().headers().dpop || ''
        return route.fulfill({ status: 401, body: '' })
    })
    await page.route('https://chat.test/login**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Sign in</h1>' }))
    await page.goto('https://chat.test/')
    await page.evaluate(() => Object.assign(window, {
        hanasandDeviceProofReady: Promise.resolve({
            create: async (_token: string, _method: string, url: string) => ({
                proof: 'device-bound-proof',
                publicJwk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' },
                url,
            }),
        }),
    }))
    await page.getByText('Account').click()
    await expect(page).toHaveURL(/\/login\?path=%2F&expired=true/, { timeout: 15_000 })
    expect(attempts).toBeGreaterThanOrEqual(3)
    expect(proofHeader).toBe('device-bound-proof')
})

test('keeps retrying when Identity cannot validate the session', async ({ page }) => {
    await page.context().addCookies(['id', 'access_token'].map(name => ({ name, value: 'fixture', url: 'https://chat.test/' })))
    let attempts = 0
    let sessionChecks = 0
    await page.routeWebSocket('**/client/ws/gpt**', socket => { attempts++; socket.close() })
    await page.route('https://identity.hanasand.com/api/auth/token/fixture', route => {
        sessionChecks++
        return route.fulfill({ status: 503, body: '' })
    })
    await page.route('https://chat.test/login**', route => route.fulfill({ contentType: 'text/html', body: '<h1>Sign in</h1>' }))
    await page.goto('https://chat.test/')
    await page.evaluate(() => Object.assign(window, {
        hanasandDeviceProofReady: Promise.resolve({
            create: async (_token: string, _method: string, url: string) => ({
                proof: 'device-bound-proof',
                publicJwk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y' },
                url,
            }),
        }),
    }))
    await page.getByText('Account').click()
    await expect.poll(() => sessionChecks).toBeGreaterThan(0)
    expect(page.url()).toBe('https://chat.test/')
    expect(attempts).toBeGreaterThanOrEqual(3)
})
