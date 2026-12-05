import { expect, test } from 'bun:test'
import { randomUUID } from 'node:crypto'
import { unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readCachedAsset, writeCachedAsset } from '../src/app/api/studio/building-assets/diskCache'

test('stores immutable asset bytes on disk for subsequent server processes', async () => {
    const id = `${randomUUID()}.glb`
    const body = new TextEncoder().encode('model bytes').buffer
    try {
        await writeCachedAsset(id, { body, type: 'model/gltf-binary' })
        const cached = await readCachedAsset(id)
        expect(cached?.type).toBe('model/gltf-binary')
        expect(new TextDecoder().decode(cached?.body)).toBe('model bytes')
        expect(await readCachedAsset('../not-an-asset.glb')).toBeUndefined()
    } finally { await unlink(join(tmpdir(), 'hanasand-studio-assets-v1', id)).catch(() => {}) }
})
