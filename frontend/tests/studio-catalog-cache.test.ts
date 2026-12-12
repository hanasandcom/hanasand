import { expect, test } from 'bun:test'
import { GET } from '../src/app/api/studio/buildings/route'
import { asFetch } from './helpers/fetch'

test('local catalog survives a temporary upstream rate limit', async () => {
    const oldFetch = globalThis.fetch
    const oldNow = Date.now
    let now = 10000
    let calls = 0
    try {
        Date.now = () => now
        globalThis.fetch = asFetch((async () => {
            calls++
            return calls === 1 ? Response.json({ buildings: [{ id: 'gold-mine' }] }) : new Response('', { status: 429 })
        }))
        const first = await GET()
        expect(await first.json()).toEqual({ buildings: [{ id: 'gold-mine' }] })
        expect((await GET()).status).toBe(200)
        expect(calls).toBe(1)
        now += 6000
        const rateLimited = await GET()
        expect(rateLimited.status).toBe(200)
        expect(await rateLimited.json()).toEqual({ buildings: [{ id: 'gold-mine' }] })
        expect(calls).toBe(2)
    } finally { globalThis.fetch = asFetch(oldFetch); Date.now = oldNow }
})
