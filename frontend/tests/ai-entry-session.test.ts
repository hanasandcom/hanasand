import { expect, test } from 'bun:test'
import { NextRequest } from 'next/server'
import { prepareAiPageSession } from '../src/utils/proxy/aiPageSession'

test('guest AI entry pages are distinct from private conversation IDs', async () => {
    for (const path of ['/ai', '/ai/window', '/ai/private-chat']) {
        const request = new NextRequest('https://hanasand.com' + path)
        const session = await prepareAiPageSession(request, path, new Headers())
        expect(session.requiresAuth).toBe(path === '/ai/private-chat')
    }
})

test('a stale AI navigation cannot clear a newer session or render its private data', async () => {
    const cookie = 'id=fixture; access_token=old; session_expires_at=2001-01-01'
    const request = new NextRequest('https://hanasand.com/ai', { headers: { cookie } })
    const headers = new Headers(request.headers)
    const session = await prepareAiPageSession(request, '/ai', headers)
    expect(headers.has('cookie')).toBe(false)
    expect(session.response?.headers.has('set-cookie')).toBe(false)
})
