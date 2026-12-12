import { expect, test } from 'bun:test'
import { AssetFetchError, loadAsset } from '../src/app/api/studio/building-assets/assetCache'
import { asFetch } from './helpers/fetch'

test('shares simultaneous downloads and caches successful assets', async () => {
    const original = globalThis.fetch
    let calls = 0
    globalThis.fetch = asFetch((async () => { calls++; return new Response('image', { headers: { 'content-type': 'image/png' } }) }))
    try {
        const [a, b] = await Promise.all([loadAsset('cache-test.png'), loadAsset('cache-test.png')])
        expect(calls).toBe(1)
        expect(a).toBe(b)
        expect(a.type).toBe('image/png')
        await loadAsset('cache-test.png')
        expect(calls).toBe(1)
    } finally { globalThis.fetch = asFetch(original) }
})

test('does not cache rate-limited responses', async () => {
    const original = globalThis.fetch
    let calls = 0
    globalThis.fetch = asFetch((async () => { calls++; return calls === 1 ? new Response(null, { status: 429, headers: { 'retry-after': '5' } }) : new Response('ok') }))
    try {
        await expect(loadAsset('retry-test.png')).rejects.toBeInstanceOf(AssetFetchError)
        await loadAsset('retry-test.png')
        expect(calls).toBe(2)
    } finally { globalThis.fetch = asFetch(original) }
})
