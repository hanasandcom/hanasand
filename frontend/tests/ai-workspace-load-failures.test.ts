import { mock, test, expect } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

let cookieValues: Record<string, string | undefined> = {}
let sessionExpired = false
const received: Record<string, unknown>[] = []

mock.module('next/headers', () => ({
    headers: async () => new Headers({ 'x-hanasand-ai-session-expired': sessionExpired ? '1' : '0' }),
    cookies: async () => ({ get: (name: string) => ({ value: cookieValues[name] }) }),
}))
mock.module('../src/app/ai/AIWorkspaceClientLoader', () => ({
    default: (props: Record<string, unknown>) => {
        received.push(props)
        return createElement('div', { 'data-ai-workspace': 'ready' })
    },
}))

const { default: AIWorkspacePage } = await import('../src/app/ai/AIWorkspacePage')

async function renderPage() {
    return renderToStaticMarkup(await AIWorkspacePage())
}

test('missing sign-in state gives the client a usable guest workspace', async () => {
    cookieValues = {}
    sessionExpired = false
    received.length = 0

    expect(await renderPage()).toContain('data-ai-workspace="ready"')
    expect(received.at(-1)).toMatchObject({ isAuthenticated: false, initialWorkspaceLoaded: true, initialSessionExpired: false })
})

test('expired signed-in sessions reach the AI client loader for its recovery flow', async () => {
    cookieValues = { id: 'user-1', access_token: 'session-token' }
    sessionExpired = true
    received.length = 0

    expect(await renderPage()).toContain('data-ai-workspace="ready"')
    expect(received.at(-1)).toMatchObject({ isAuthenticated: true, initialWorkspaceLoaded: false, initialSessionExpired: true })
})
