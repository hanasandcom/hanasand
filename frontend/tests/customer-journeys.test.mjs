// node --test tests/customer-journeys.test.mjs
// Add HANASAND_PUBLIC_SMOKE=1 to exercise the public, signed-out GET journeys.
import assert from 'node:assert/strict'
import test from 'node:test'

const site = 'https://hanasand.com'
const identity = 'https://identity.hanasand.com/login'
const status = 'https://status.hanasand.com/'
const live = { skip: process.env.HANASAND_PUBLIC_SMOKE !== '1' }

async function read(url) {
    // Never follow an unexpected redirect or forward a session to another service.
    const response = await fetch(url, { headers: { Connection: 'close' }, redirect: 'manual', signal: AbortSignal.timeout(10000) })
    if (response.status !== 200) await response.body?.cancel()
    if (response.status >= 400) throw new Error(`HTTP ${response.status} at ${url}`)
    return response
}

function redirect(response, from) {
    assert.ok([301, 302, 303, 307, 308].includes(response.status), `Expected redirect from ${from}, received ${response.status}`)
    const location = response.headers.get('location')
    assert.ok(location, `Missing Location from ${from}`)
    return new URL(location, from)
}

async function checkLogin(path, get) {
    const target = site + path
    let next = redirect(await get(target), target)
    if (next.origin === site && next.pathname === '/login') {
        assert.equal(next.searchParams.get('path'), path)
        const bridge = site + '/login?path=' + encodeURIComponent(path)
        next = redirect(await get(bridge), bridge)
    }
    assert.equal(next.origin + next.pathname, identity)
    assert.deepEqual(next.searchParams.getAll('returnTo'), [target])
}

async function documentAt(url) {
    const response = await read(url)
    assert.equal(response.status, 200, url)
    assert.match(response.headers.get('content-type') ?? '', /text\/html/i)
    return (await response.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
}

test('monitoring setup survives both identity handoffs', async () => {
    const path = '/automation?setup=dwm'
    const bridge = site + '/login?path=' + encodeURIComponent(path)
    const login = identity + '?returnTo=' + encodeURIComponent(site + path)
    const fixture = new Map([[site + path, bridge], [bridge, login]])
    const get = async url => {
        assert.ok(fixture.has(url))
        return Response.redirect(fixture.get(url), 307)
    }
    await checkLogin(path, get)
    fixture.set(bridge, identity + '?returnTo=' + encodeURIComponent(site + '/automation'))
    await assert.rejects(checkLogin(path, get), assert.AssertionError)
})

test('an unexpected external redirect is rejected without visiting it', async () => {
    let calls = 0
    await assert.rejects(checkLogin('/dashboard', async () => {
        calls++
        return Response.redirect('https://example.invalid/login', 307)
    }), assert.AssertionError)
    assert.equal(calls, 1)
})

for (const path of ['/organizations', '/automation?setup=dwm', '/findings', '/vms', '/logs/realtime', '/activation', '/integrations', '/notifications', '/executive-reports?days=30']) {
    test(`signed-out ${path} preserves its destination through Identity`, live, () => checkLogin(path, read))
}

test('pricing links to the subscription flow and preserves the destination at sign-in', live, async () => {
    assert.match(await documentAt(site + '/pricing'), /href="\/subscription"/)
    await checkLogin('/subscription', read)
})

test('developer onboarding points to a usable intelligence API contract', live, async () => {
    const html = await documentAt(site + '/developers')
    assert.match(html, /id="api-access"/)
    assert.match(html, /href="\/api\/openapi\/ti"/)
    assert.match(html, /X-API-Key/)
    const response = await read(site + '/api/openapi/ti')
    assert.equal(response.status, 200)
    const spec = await response.json()
    assert.ok(spec.servers.some(server => server.url === 'https://api.hanasand.com/api/v1'))
    const key = spec.components.securitySchemes.ApiKey
    assert.deepEqual([key.type, key.in, key.name], ['apiKey', 'header', 'X-API-Key'])
    assert.ok(spec.paths['/actors'].get.security.some(option => Array.isArray(option.ApiKey)))
})

test('homepage status link reaches the independent status service', live, async () => {
    const html = await documentAt(site + '/')
    if (html.includes('href="/status"')) {
        assert.equal(redirect(await read(site + '/status'), site + '/status').href, status)
    } else {
        assert.match(html, /href="https:\/\/status\.hanasand\.com\/?"/)
    }
    assert.match(await documentAt(status), /<title>[^<]*status/i)
})

test('onboarding offers public investigation and a sign-in boundary for workspace reports', live, async () => {
    const start = await documentAt(site + '/getting-started')
    for (const path of ['/demo', '/intelligence', '/executive-reports', '/automation?setup=dwm', '/developers#api-access', '/pricing']) {
        assert.ok(start.includes('href="' + path + '"'), 'Missing onboarding path ' + path)
    }
    const demo = await documentAt(site + '/demo')
    assert.match(demo, /fictional data/i)
    assert.match(demo, /Inspect infrastructure/)
    const claims = await documentAt(site + '/intelligence')
    assert.match(claims, /href="\/ti"/)
    assert.match(claims, /href="\/demo"/)
    assert.match(claims, /href="\/executive-reports"/)
    await checkLogin('/executive-reports', read)
})

test('frontend and upstream API are healthy', live, async () => {
    const response = await read(site + '/api/health')
    assert.equal(response.status, 200)
    const health = await response.json()
    assert.equal(health.service, 'frontend')
    assert.equal(health.ok, true)
    assert.equal(health.api?.ok, true)
})
