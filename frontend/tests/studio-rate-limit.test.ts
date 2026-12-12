import { expect, test } from 'bun:test'
import { setEnvironmentVariable } from './helpers/env'
import { loadStudio } from '../src/utils/studio'
import { asFetch } from './helpers/fetch'

test('local Buildings page retains its last document during rate limiting', async () => {
    const originalFetch = globalThis.fetch
    const originalNow = Date.now
    const originalEnv = process.env.NODE_ENV
    const document = { id: 4, title: 'Buildings', body: '', revision: 1 }
    let now = 10000
    let requests = 0
    try {
        setEnvironmentVariable('NODE_ENV', 'development')
        Date.now = () => now
        globalThis.fetch = asFetch((async () => {
            requests++
            return requests === 1 ? Response.json(document) : new Response('', { status: 429 })
        }))
        expect(await loadStudio(4)).toEqual(document)
        expect(await loadStudio(4)).toEqual(document)
        expect(requests).toBe(1)
        now += 6000
        expect(await loadStudio(4)).toEqual(document)
        expect(requests).toBe(2)
    } finally {
        globalThis.fetch = originalFetch
        Date.now = originalNow
        setEnvironmentVariable('NODE_ENV', originalEnv)
    }
})
