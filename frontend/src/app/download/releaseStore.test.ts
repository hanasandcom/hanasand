import { expect, test } from 'bun:test'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ReleaseStore } from './releaseStore'

test('only complete CLI releases can replace the current installer', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'release-test-'))
    try {
        const store = new ReleaseStore(dir, () => { throw Error('Unexpected database access') })
        const id = await store.start()
        await expect(store.chunk(id, '../install.sh', 0, Buffer.from('invalid'))).rejects.toThrow()
        await store.chunk(id, 'install.sh', 0, Buffer.from('incomplete'))
        await expect(store.publish(id)).rejects.toThrow('Missing')
        expect(await store.resolve(['cli-releases', '..', 'hanasand-linux-arm64'])).toBeNull()
        expect(await store.resolve(['cli-releases', '0.1.9', 'unknown'])).toBeNull()
    } finally {
        await rm(dir, { recursive: true, force: true })
    }
})
