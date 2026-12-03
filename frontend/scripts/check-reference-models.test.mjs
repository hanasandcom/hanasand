import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { checkReferenceModels } from './check-reference-models.mjs'

function glb() {
    const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, meshes: [{ primitives: [{}] }] }))
    const padded = Buffer.alloc(Math.ceil(json.length / 4) * 4, 0x20)
    json.copy(padded)
    const head = Buffer.alloc(20)
    head.write('glTF'); head.writeUInt32LE(2, 4); head.writeUInt32LE(20 + padded.length, 8)
    head.writeUInt32LE(padded.length, 12); head.write('JSON', 16)
    return Buffer.concat([head, padded])
}

test('only a reviewed, exact reference and unchanged GLB passes', async () => {
    const root = await mkdtemp(join(tmpdir(), 'studio-model-test-'))
    try {
        await mkdir(join(root, 'reference-sprites'))
        await writeFile(join(root, 'reference-sprites', 'wall-1.png'), 'reference')
        const bytes = glb()
        await writeFile(join(root, 'wall.glb'), bytes)
        const entry = { reference: 'wall-1', mesh: 'wall.glb', triangles: 1, sha256: createHash('sha256').update(bytes).digest('hex'), sourceCommit: 'a'.repeat(40), review: 'Reviewed against level 1', status: 'reviewed' }
        const manifest = { format: 'studio-reviewed-reference-models-v1', models: [entry] }
        assert.deepEqual(await checkReferenceModels(manifest, root), [])
        assert.ok((await checkReferenceModels({ ...manifest, models: [null] }, root)).length)
        assert.ok((await checkReferenceModels({ ...manifest, models: [{ ...entry, status: 'draft' }] }, root)).length)
        assert.ok((await checkReferenceModels({ ...manifest, models: [{ ...entry, reference: 'wall-2' }] }, root)).length)
        assert.ok((await checkReferenceModels({ ...manifest, models: [entry, entry] }, root)).length)
        await writeFile(join(root, 'wall.glb'), 'changed')
        assert.ok((await checkReferenceModels(manifest, root)).length)
    } finally { await rm(root, { recursive: true, force: true }) }
})
