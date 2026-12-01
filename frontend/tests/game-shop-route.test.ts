import { expect, mock, test } from 'bun:test'
import { NextRequest, NextResponse } from 'next/server'

let signedIn = false
mock.module('@/utils/proxy/requireApiSession', () => ({
    default: async () => signedIn
        ? { identity: { id: 'player', token: 'session', canEditInternalPages: false } }
        : { response: NextResponse.json({ error: 'Sign in' }, { status: 401, headers: { 'cache-control': 'no-store' } }) },
}))
const { GET } = await import('../src/app/api/game-shop/route')

test('shop requires a session and never exposes an invented balance or offer', async () => {
    const request = new NextRequest('https://hanasand.com/api/game-shop')
    signedIn = false
    const anonymous = await GET(request)
    expect(anonymous.status).toBe(401)
    expect(anonymous.headers.get('cache-control')).toBe('no-store')
    signedIn = true
    const unavailable = await GET(request)
    expect(unavailable.status).toBe(503)
    expect(unavailable.headers.get('cache-control')).toBe('no-store')
    expect(await unavailable.json()).toEqual({ error: 'Game balances and the shop are currently unavailable.' })
})
