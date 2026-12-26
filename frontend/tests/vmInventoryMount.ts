import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test, type Page } from '@playwright/test'
import postcss from 'postcss'
import tailwind from '@tailwindcss/postcss'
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

export async function mount(page: Page, status = 'RUNNING', failOnce?: string, missing = false) {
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
