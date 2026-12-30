import { expect, test } from '@playwright/test'
import { tools } from '../src/utils/routes/toolCatalog'
import { setupRenderProofSession } from './helpers/renderProofSession'

test('signed-in directory, tool details, related links and destinations cover all 24 tools', async ({ context, baseURL }) => {
    test.setTimeout(10 * 60_000)
    await setupRenderProofSession(context, baseURL)
    const absolute = (path: string) => new URL(path, baseURL || 'http://127.0.0.1:3000').toString()
    const headers = {
        'x-hanasand-render-proof-auth': 'local-dashboard-render-proof',
        cookie: 'id=dashboard-render-proof-user; access_token=local-dashboard-render-proof-token',
    }
    const response = await context.request.get(absolute('/tools'), { headers })
    expect(response?.status()).toBe(200)
    expect(await response.text()).toContain('Explore tools')

    for (const item of tools) {
        const detail = await context.request.get(absolute('/tools/' + item.slug), { headers, timeout: 90_000 })
        expect(detail?.status(), `${item.title} detail response`).toBe(200)
        const html = await detail.text()
        expect(html, `${item.title} heading`).toContain(item.title)
        expect(html, `${item.title} open link`).toContain(`href="${item.href}"`)
        let relatedCount = 0
        for (const slug of item.next) {
            expect(html, `${item.title} → ${slug}`).toContain(`href="/tools/${slug}"`)
            relatedCount++
        }
        expect(relatedCount).toBe(item.next.length)

        const destination = await context.request.get(absolute(item.href), { headers, timeout: 90_000 })
        expect(destination?.status(), `${item.title} destination response`).toBeLessThan(500)
        expect(new URL(destination.url()).pathname, `${item.title} destination`).not.toBe('/login')
    }
})

test('alert handoff opens a prefilled case draft after the sign-in boundary', async ({ page, context, baseURL }) => {
    await setupRenderProofSession(context, baseURL)
    await page.route('**/api/cases**', route => route.fulfill({ json: { items: [], cases: [], total: 0, warnings: [] } }))
    let handoffBody: Record<string, unknown> | undefined
    await page.route('**/api/findings/alerts/alert-42/case-handoff', async route => {
        handoffBody = route.request().postDataJSON() as Record<string, unknown>
        await route.fulfill({ json: { alertCaseHandoff: { caseId: 'case-42' } } })
    })
    await page.goto('/cases?alert=alert-42&investigate=alert-42&draft=case')

    await expect(page.getByRole('heading', { name: 'Create case' })).toBeVisible()
    await expect(page.getByLabel('Title')).toHaveValue('Investigate alert-42')
    await page.getByLabel('Description').fill('Review the alert evidence and determine impact.')
    await page.getByRole('button', { name: 'Create case', exact: true }).click()
    await expect(page).toHaveURL(/\/cases\/case-42\?alertId=alert-42$/)
    expect(handoffBody).toMatchObject({
        tenantId: 'dashboard-render-proof-user', actor: 'dashboard',
        note: 'Review the alert evidence and determine impact.',
    })
})
