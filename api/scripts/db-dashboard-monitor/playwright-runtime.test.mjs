import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import test from 'node:test'
import { launchChromium } from './playwright-runtime.mjs'

test('resolves the host Playwright fallback and CLI from the frontend checkout', async() => {
    const requireFromFrontend = createRequire(new URL('../../../frontend/package.json', import.meta.url))
    const playwrightEntry = requireFromFrontend.resolve('playwright')
    assert.match(playwrightEntry, /frontend[\\/]node_modules[\\/]playwright[\\/]index\.js$/)
    await access(resolve(dirname(playwrightEntry), 'cli.js'))
})

test('uses the installed Playwright browser without reinstalling it', async () => {
    let installCalls = 0
    let launchCalls = 0
    const browser = { launch: async () => { launchCalls += 1; return 'browser' } }
    const result = await launchChromium(browser, '/playwright/cli.js', { headless: true }, {
        install: async () => { installCalls += 1; return { code: 0 } },
    })
    assert.equal(result, 'browser')
    assert.equal(installCalls, 0)
    assert.equal(launchCalls, 1)
})

test('installs the matching Playwright Chromium and retries launch when its executable is missing', async () => {
    let installed = false
    let launchCalls = 0
    const browser = { launch: async () => {
        launchCalls += 1
        if (!installed) throw new Error('browserType.launch: Executable doesn\'t exist at /cache/chromium/headless-shell')
        return 'browser'
    } }
    const result = await launchChromium(browser, '/playwright/cli.js', { headless: true }, {
        install: async cliPath => {
            assert.equal(cliPath, '/playwright/cli.js')
            installed = true
            return { code: 0 }
        },
    })
    assert.equal(result, 'browser')
    assert.equal(launchCalls, 2)
})

test('surfaces an installer failure instead of retrying browser launch blindly', async () => {
    await assert.rejects(
        launchChromium({ launch: async () => { throw new Error('browserType.launch: Executable doesn\'t exist at /cache/chromium/headless-shell') } }, '/playwright/cli.js', {}, {
            install: async () => ({ code: 1, stderr: 'download failed' }),
        }),
        /Playwright Chromium was missing and installation failed: download failed/,
    )
})

test('does not install Chromium for unrelated launch failures', async () => {
    let installCalls = 0
    await assert.rejects(
        launchChromium({ launch: async () => { throw new Error('browser failed to start') } }, '/playwright/cli.js', {}, {
            install: async () => { installCalls += 1; return { code: 0 } },
        }),
        /browser failed to start/,
    )
    assert.equal(installCalls, 0)
})
