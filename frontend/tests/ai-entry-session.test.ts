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
