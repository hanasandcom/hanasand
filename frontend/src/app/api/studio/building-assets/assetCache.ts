import config from '@/config'
import { readCachedAsset, writeCachedAsset } from './diskCache'

type Asset = { body: ArrayBuffer, type: string }
type Entry = { promise: Promise<Asset>, size: number }
const limit = 256 * 1024 * 1024
const cache = new Map<string, Entry>()
let bytes = 0

export class AssetFetchError extends Error {
    constructor(readonly status: number, readonly retryAfter: string | null = null) { super('Asset unavailable') }
}

export function loadAsset(id: string): Promise<Asset> {
    const existing = cache.get(id)
    if (existing) { cache.delete(id); cache.set(id, existing); return existing.promise }
    const entry: Entry = { size: 0, promise: Promise.resolve({ body: new ArrayBuffer(0), type: '' }) }
    entry.promise = readCachedAsset(id).then(async disk => {
        if (disk) return disk
        const response = await fetch(`${config.url.api}/studio/building-assets/${id}`, { cache: 'no-store', signal: AbortSignal.timeout(30000) })
        if (!response.ok) throw new AssetFetchError(response.status, response.headers.get('retry-after'))
        const asset = { body: await response.arrayBuffer(), type: (response.headers.get('content-type') || 'application/octet-stream').split(';')[0] }
        await writeCachedAsset(id, asset)
        return asset
    }).then(asset => {
        if (cache.get(id) !== entry) return asset
        entry.size = asset.body.byteLength
        bytes += entry.size
        while (bytes > limit && cache.size) {
            const oldest = cache.keys().next().value as string
            const removed = cache.get(oldest)!
            cache.delete(oldest)
            bytes -= removed.size
        }
        return asset
    }).catch(error => { if (cache.get(id) === entry) cache.delete(id); throw error })
    cache.set(id, entry)
    return entry.promise
}
