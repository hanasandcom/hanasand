import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { expect, test, type Page } from '@playwright/test'

// Fixture requests never reach a live host. The optional real run requires a
// pre-authenticated disposable Playwright state and a dedicated reusable VM.
// Only the random test hostname is retired. The VM and its test build persist.
test.use({ trace: 'off', screenshot: 'off', video: 'off', serviceWorkers: 'block' })
test.describe.configure({ retries: 0 })

type Target = { origin: string, user: string, vm: string, repo: string, source: string }
const fixture: Target = { origin: 'http://127.0.0.1:38192', user: 'fixture', vm: 'e2e-app-north', repo: 'fixture/web', source: 'chat' }

function bundle() {
    const entry = `import {createRoot} from 'react-dom/client'
import {AppRouterContext} from 'next/dist/shared/lib/app-router-context.shared-runtime'
import WorkspaceProvider from './src/components/organizations/workspaceProvider'
import {SearchParamsContext,PathnameContext} from 'next/dist/shared/lib/hooks-client-context.shared-runtime'
import Launch from './src/app/dashboard/deployments/launch'
import ComposePublication from './src/app/dashboard/applications/ComposePublication'
import ServiceDomains from './src/app/dashboard/deployments/ServiceDomains'
const target = {name:'e2e-app-north', manageable:true, status:'running', personal:true}
const source = {id:'chat',name:'fixture/web',repositoryId:'git',branch:'main',title:'Web',deployable:true,
    gitlab:false,owned:true,variables:[],api:false}
const deployment = {id:'run',guestPort:3000,serviceName:'web',status:'running'}
createRoot(document.querySelector('#root')).render(<AppRouterContext.Provider value={{refresh(){},prefetch(){}}}>
<SearchParamsContext.Provider value={new URLSearchParams(location.search)}><PathnameContext.Provider value={location.pathname}>
<WorkspaceProvider initial={null} enabled>{location.search==='?new=1' ? <Launch targets={[target]} sources={[source]} allowPreview deployments={[]}
    quota={{remaining:3,runningRemaining:1}}/> : location.search==='?stack' ?
    <ComposePublication app={{...deployment,vmName:target.name}} port={8080} version={'a'.repeat(64)}/> : <ServiceDomains name={target.name} deployment={deployment}/>}
</WorkspaceProvider></PathnameContext.Provider></SearchParamsContext.Provider></AppRouterContext.Provider>)`
    return execFileSync('bun', ['-'], { cwd: process.cwd(), maxBuffer: 10000000, encoding: 'utf8', input: `
const result=await Bun.build({entrypoints:['virtual:app'],target:'browser',define:{'process.env.NODE_ENV':'"production"'},
plugins:[{name:'entry',setup(builder){
    builder.onResolve({filter:/^virtual:app$/},()=>({path:'entry',namespace:'fixture'}))
    builder.onLoad({filter:/.*/,namespace:'fixture'},()=>({loader:'tsx',resolveDir:process.cwd(),contents:${JSON.stringify(entry)}}))
}}]})
if(!result.success) throw Error(result.logs.join('\\n'))
console.log(await result.outputs[0].text())` })
}

async function localSession(page: Page) {
    const code = bundle()
    const secret = randomUUID()
    const token = randomUUID()
    let published: {id: string, name: string, hostname: string, type: string, port: number} | undefined
    let launched = false
    await page.route('**/*', async route => {
        const request = route.request()
        const url = new URL(request.url())
        if (url.origin !== fixture.origin) return route.abort()
        const path = url.pathname
        if (path === '/login') return route.fulfill({ contentType: 'text/html; charset=utf-8',
            body: '<form method="post" action="/session"><input name="password" type="password"><button>Sign in</button></form>' })
        if (path === '/session' && request.method() === 'POST' && request.postData() === 'password=' + secret) {
            return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<script>
                document.cookie="access_token=${token}; Path=/; SameSite=Strict"
                document.cookie="id=fixture; Path=/; SameSite=Strict"
                </script><p>Signed in</p>` })
        }
        if (!(await request.headerValue('cookie'))?.includes('access_token=' + token)) return route.fulfill({ status: 401 })
        if (path === '/applications') return route.fulfill({ contentType: 'text/html; charset=utf-8',
            body: '<div id="root"></div><script>window.process={env:{NODE_ENV:"production"}}</script><script src="/app.js"></script>' })
        if (path === '/app.js') return route.fulfill({ contentType: 'text/javascript; charset=utf-8', body: code })
        if (path === '/api/organizations') return route.fulfill({ json: { organizations: [] } })
        if (request.headers().authorization !== 'Bearer ' + token || request.headers().id !== fixture.user) {
            return route.fulfill({ status: 403 })
        }
        if (path === '/api/backend/ai/deployments' && request.method() === 'POST') {
            expect(request.postDataJSON()).toMatchObject({ vmName: fixture.vm, expectedRepositoryId: 'git', conversationId: fixture.source,
                port: '3000', healthPath: '/', environment: 'staging', accessPolicy: 'owner_only' })
            launched = true
            return route.fulfill({ json: { deployment: { serviceName: 'web', vmName: fixture.vm, status: 'running' } } })
        }
        const vm = '/api/backend/vm/' + fixture.vm
        if (path === vm) return route.fulfill({ json: [{ name: fixture.vm, owner: fixture.user, created_by: fixture.user,
            can_manage: true, status: 'Running', access_users: [] }] })
        const services = vm + '/public-services'
        if (path === services && request.method() === 'GET') return route.fulfill({ json: {
            services: published ? [published] : [], canManage: true, hostname: fixture.vm + '.hanasand.com',
        } })
        const stack = path==='/api/backend/applications/run/publish/'+fixture.vm
        if ((stack || (launched && path === services)) && request.method() === 'POST' && !published) {
            const { name, type, port } = request.postDataJSON()
            expect({ type, port }).toEqual({ type: 'http', port: stack ? 8080 : 3000 })
            if (stack) expect(request.postDataJSON()).toMatchObject({version:'a'.repeat(64),confirm:name+'.hanasand.com'})
            published = { name, type, port, hostname: name + '.hanasand.com', id: '11' }
            return route.fulfill({ status: 201, json: published })
        }
        if (published && path === services + '/11/verify' && request.method() === 'POST') {
            return route.fulfill({ json: { hostname: published.hostname, checkedAt: new Date().toISOString(), status: 200 } })
        }
        if (published && path === services + '/11' && request.method() === 'DELETE') {
            published = undefined
            return route.fulfill({ json: { ok: true } })
        }
        return route.fulfill({ status: 404 })
    })
    await page.goto(fixture.origin + '/login')
    await page.locator('[name=password]').fill(secret)
    await page.getByRole('button', { name: 'Sign in' }).click()
    await expect(page.getByText('Signed in')).toBeVisible()
}

async function walkthrough(page: Page, target: Target) {
    const { origin, user, vm, repo, source } = target
    const alias = 'e2e-' + randomUUID().slice(0, 12)
    await page.goto(origin + '/applications?new=1')
    const inspect = (cleanup = false) => page.evaluate(async ({ user, vm, alias, cleanup, origin }) => {
        if (location.origin !== origin) return false
        const cookie = (name: string) => decodeURIComponent(document.cookie.split('; ').find(s=>s.startsWith(name + '='))?.slice(name.length + 1) || '')
        if (cookie('id') !== user || !cookie('access_token') || cookie('impersonating_id')) return false
        const headers = { id: user, Authorization: 'Bearer ' + cookie('access_token') }
        const path = '/api/backend/vm/' + vm
        const get = async (url: string) => {
            const response = await fetch(url, { headers, cache: 'no-store', redirect: 'error' })
            if (!response.ok) throw Error('Cannot verify disposable fixture')
            return response.json()
        }
        const rows = await get(path)
        if (rows.length !== 1 || rows[0].name !== vm || rows[0].owner !== user || rows[0].created_by !== user ||
            !rows[0].can_manage || rows[0].organization_id || rows[0].access_users?.length || rows[0].deleted_at) return false
        const routes = path + '/public-services'
        const data = await get(routes)
        if (!cleanup) return data.canManage && !data.services.length && rows[0].status.toLowerCase() === 'running'
        const match = data.services.find((s: {name: string}) => s.name === alias)
        if (!match) return true
        if (match.type !== 'http' || match.port !== 3000 || !/^\d+$/.test(match.id)) return false
        const deleted = await fetch(routes + '/' + match.id, { method: 'DELETE', headers, redirect: 'error' })
        return deleted.ok && !(await get(routes)).services.some((s: {name: string}) => s.name === alias)
    }, { origin, user, vm, alias, cleanup })
    expect(await inspect(), 'Expected an isolated, owned VM with no published routes').toBe(true)
    await page.getByLabel('Repository and conversation').selectOption(source)
    await page.locator('select[name=vmName]').selectOption(vm)
    await page.locator('input[name=port]').fill('3000')
    await page.locator('input[name=healthPath]').fill('/')
    page.once('dialog', dialog => dialog.message() === 'Deploy ' + repo + ' from remote branch main to ' + vm + ' (staging)?'
        ? dialog.accept() : dialog.dismiss())
    await page.getByRole('button', { name: 'Deploy · Owner only' }).click()
    await expect(page.getByText(/Private health check passed/)).toBeVisible({ timeout: 180000 })
    const app = await page.getByRole('link', { name: /Open application/ }).getAttribute('href')
    expect(app?.startsWith('/applications?app=' + encodeURIComponent(vm + '/'))).toBe(true)
    await page.goto(origin + app)
    await page.locator('summary').filter({hasText: /^Publish /}).first().click()
    await page.getByLabel(/Website name/).fill(alias)
    await expect(page.getByLabel('Guest HTTP port')).toHaveValue('3000')
    await page.getByRole('button', { name: 'Review public access' }).click()
    await expect(page.getByText(/Anyone can reach/)).toContainText(alias + '.hanasand.com')
    try {
        await page.getByRole('button', { name: 'Publish publicly' }).click()
        const route = page.getByRole('article').filter({hasText: alias + '.hanasand.com'})
        await expect(async () => {
            await route.getByRole('button', { name: 'Verify public HTTPS' }).click()
            await expect(route.getByText(/HTTPS · HTTP 2\d\d/)).toBeVisible({ timeout: 8000 })
        }).toPass({ timeout: 90000, intervals: [5000] })
    } finally {
        expect(await inspect(true), 'Unable to confirm cleanup of ' + alias).toBe(true)
    }
}

test('isolated application launch, publication, HTTPS check and route removal', async ({ page }) => {
    page.setDefaultTimeout(4000)
    await localSession(page)
    await walkthrough(page, fixture)
})

test('opt-in disposable application deployment', async ({ browser }) => {
    const env = process.env
    test.skip(env.APP_E2E_LIVE !== '1', 'Requires explicit disposable test infrastructure.')
    test.setTimeout(420000)
    const origin = env.APP_E2E_ORIGIN || ''
    const vm = env.APP_E2E_VM || ''
    const user = env.APP_E2E_USER || ''
    const repo = env.APP_E2E_REPO || ''
    const source = env.APP_E2E_SOURCE || ''
    expect(origin).toMatch(/^https:\/\/([a-z0-9-]+\.)?staging\.hanasand\.com$/)
    expect(vm).toMatch(/^e2e-app-[a-z0-9-]+$/)
    expect(user && source && env.APP_E2E_STATE).toBeTruthy()
    expect(repo).toMatch(/^[\w-]+\/[\w.-]+$/)
    expect(env.APP_E2E_CONSENT === [origin,user,vm,repo,source,'deploy-main-and-publish'].join('|')).toBe(true)
    const context = await browser.newContext({ storageState: env.APP_E2E_STATE, serviceWorkers: 'block' })
    try { await walkthrough(await context.newPage(), { origin, vm, user, repo, source }) }
    finally { await context.close() }
})

test('a public stack requires confirming the hostname and uses its verified port',async ({page})=>{
    await localSession(page)
    await page.goto(fixture.origin+'/applications?stack')
    await page.getByText('Publish web stack').click()
    await expect(page.getByLabel('Guest HTTP port')).not.toBeEditable()
    await page.getByLabel(/Website name/).fill('stack-shop')
    await page.getByRole('button',{name:'Review public access'}).click()
    const submit=page.getByRole('button',{name:'Publish publicly'})
    await expect(submit).toBeDisabled()
    await page.getByLabel(/Type stack-shop/).fill('stack-shop.hanasand.com')
    await submit.click()
    await expect(page.getByRole('article')).toContainText('Guest port 8080')
})
