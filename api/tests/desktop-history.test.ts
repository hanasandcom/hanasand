import { expect, test } from 'bun:test'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Fastify from 'fastify'
import { getAppUpdateHistory } from '../src/handlers/app/get.ts'

test('desktop history separates platform archives and preserves the default macOS feed', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'release-test-'))
    const original = process.env.HANASAND_APP_UPDATE_DIR
    const server = Fastify()
    try {
        process.env.HANASAND_APP_UPDATE_DIR = directory
        server.get('/history', getAppUpdateHistory)
        for (const [suffix, version] of [['', '1.0.0'], ['-linux', '1.0.10'], ['-linux-1.0.2', '1.0.2'], ['-windows', '2.0.0']]) {
            await writeFile(join(directory, 'manifest' + suffix + '.json'), JSON.stringify({ version, notes: 'Update' }))
        }
        for (const [query, versions] of Object.entries({ '': ['1.0.0'], '?platform=linux': ['1.0.10', '1.0.2'], '?platform=windows': ['2.0.0'] })) {
            const response = await server.inject('/history' + query)
            expect(response.json().map((row: { version: string }) => row.version)).toEqual(versions)
        }
        expect((await server.inject('/history?platform=unknown')).statusCode).toBe(404)
    } finally {
        if (original === undefined) delete process.env.HANASAND_APP_UPDATE_DIR
        else process.env.HANASAND_APP_UPDATE_DIR = original
        await server.close()
        await rm(directory, { recursive: true })
    }
})
