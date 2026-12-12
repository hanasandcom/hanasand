import { expect, mock, test } from 'bun:test'
import { asFetch } from './helpers/fetch'

mock.module('@/config', () => ({ default: { url: { api: 'http://main-api.test/api', ai: 'http://ai-api.test/api' } } }))

const { getAiWorkspace } = await import('../src/utils/ai/getWorkspace')

test('AI workspace loads from the AI API instead of the main API', async () => {
    const previousFetch = globalThis.fetch
    let requestedUrl = ''
    const requestHeaders: { current: Headers | null } = { current: null }
    globalThis.fetch = asFetch((async (input: RequestInfo | URL, init?: RequestInit) => {
        requestedUrl = String(input)
        requestHeaders.current = new Headers(init?.headers)
        return Response.json({ conversations: [] })
    }))

    try {
        const workspace = await getAiWorkspace({ id: 'user-1', token: 'session-token' })
        expect(workspace.authStatus).toBe('ready')
        expect(requestedUrl).toBe('http://ai-api.test/api/ai/workspace')
        expect(requestHeaders.current?.get('authorization')).toBe('Bearer session-token')
        expect(requestHeaders.current?.get('id')).toBe('user-1')
    } finally {
        globalThis.fetch = previousFetch
    }
})
