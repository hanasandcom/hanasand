import { expect, mock, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement, type ReactNode } from 'react'

let cookieValues: Record<string, string> = {}
let caseClientProps: Record<string, unknown> = {}
mock.module('next/headers', () => ({ cookies: async () => ({
    get: (name: string) => cookieValues[name] ? { value: cookieValues[name] } : undefined,
}), headers: async () => new Headers() }))
mock.module('next/navigation', () => ({ redirect: (path: string) => { throw new Error(`redirect:${path}`) } }))
mock.module('hanasand/dashboard', () => ({ DashboardPage: ({ children }: { children: ReactNode }) => createElement('main', null, children) }))
mock.module('../src/app/dashboard/findings/findings', () => ({ Findings: () => null }))
mock.module('../src/app/dashboard/cases/cases-client', () => ({ default: (props: Record<string, unknown>) => { caseClientProps = props; return null } }))

const { default: FindingsPage } = await import('../src/app/dashboard/findings/page')
const { default: CasesPage } = await import('../src/app/dashboard/cases/page')

async function redirected(action: () => Promise<unknown>) {
    try {
        await action()
    } catch (error) {
        return String(error).replace(/^Error: redirect:/, '')
    }
    throw new Error('Expected the unauthenticated page to redirect.')
}

test('findings login handoff preserves query, organization, alert and the selected alerts panel', async () => {
    const location = await redirected(() => FindingsPage({ searchParams: Promise.resolve({
        q: 'acme.test', org: 'org_acme', alert: 'alert-42', panel: 'alerts',
    }) }))
    expect(location).toBe('/login?path=%2Ffindings%3Fq%3Dacme.test%26org%3Dorg_acme%26alert%3Dalert-42%26panel%3Dalerts')
})

test('case login handoff preserves a sandbox investigation through identity', async () => {
    const location = await redirected(() => CasesPage({ searchParams: Promise.resolve({
        investigate: 'example.com', source: 'sandbox', requests: '3', screenshots: '1', downloads: '0', org: 'org_acme',
    }) }))
    expect(location).toBe('/login?path=%2Fcases%3Finvestigate%3Dexample.com%26source%3Dsandbox%26requests%3D3%26screenshots%3D1%26downloads%3D0%26org%3Dorg_acme')
})

test('case login handoff preserves the source alert id through identity', async () => {
    const location = await redirected(() => CasesPage({ searchParams: Promise.resolve({
        alert: 'alert-42', investigate: 'alert-42', draft: 'case', org: 'org_acme',
    }) }))
    expect(location).toBe('/login?path=%2Fcases%3Finvestigate%3Dalert-42%26draft%3Dcase%26alert%3Dalert-42%26org%3Dorg_acme')
})

test('signed-in alert handoff opens a case draft with the alert context', async () => {
    cookieValues = { id: 'user-1', access_token: 'session-1' }
    const location = await redirected(() => FindingsPage({ searchParams: Promise.resolve({
        panel: 'alerts', alert: 'alert-42', org: 'org_acme',
    }) }))
    cookieValues = {}
    expect(location).toBe('/cases?org=org_acme&alert=alert-42&investigate=alert-42&draft=case')
})

test('signed-in cases page passes the alert and organization into the case workflow', async () => {
    cookieValues = { id: 'user-1', access_token: 'session-1' }
    const page = await CasesPage({ searchParams: Promise.resolve({ alert: 'alert-42', org: 'org_acme' }) })
    renderToStaticMarkup(page)
    cookieValues = {}
    expect(caseClientProps).toMatchObject({ initialAlertId: 'alert-42', organizationId: 'org_acme' })
})
