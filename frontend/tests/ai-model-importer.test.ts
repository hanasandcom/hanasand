import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import assimpjs from 'assimpjs'
import occtimportjs from 'occt-import-js'
import { readBlend } from '@arcue/blend'
import { blendSceneToObject } from '../src/components/ai/chat/blendModelScene'
import * as T from 'three'

const base = new URL('../node_modules/', import.meta.url)

test('bundled Assimp converts an STL fixture to renderable GLB', async () => {
    const importer = await assimpjs()
    for (const fixture of ['occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.stl']) {
        const bytes = await readFile(new URL(fixture, base))
        const files = new importer.FileList()
        files.AddFile(fixture.split('/').pop()!, bytes)
        const result = importer.ConvertFileList(files, 'glb2')
        expect(result.IsSuccess()).toBe(true)
        expect(result.FileCount()).toBeGreaterThan(0)
        expect(result.GetFile(0).GetContent().byteLength).toBeGreaterThan(100)
    }
})

test('OCCT converts STEP and IGES fixtures into meshes', async () => {
    const cad = await occtimportjs()
    const cases = [
        ['occt-import-js/test/testfiles/cube-fcstd/cube.step', 'ReadStepFile'],
        ['occt-import-js/test/testfiles/cube-10x10mm/Cube 10x10.igs', 'ReadIgesFile'],
    ] as const
    for (const [path, method] of cases) {
        const bytes = new Uint8Array(await readFile(new URL(path, base)))
        const result = cad[method](bytes, null)
        expect(result.success).toBe(true)
        expect(result.meshes.length).toBeGreaterThan(0)
        expect(result.meshes[0].attributes.position.array.length).toBeGreaterThan(0)
    }
})

test('worker forwards companion files with the selected glTF document', async () => {
    const worker = await readFile(new URL('../public/chat-model-worker.js', import.meta.url), 'utf8')
    expect(worker).toContain('data.companionFiles || []')
    expect(worker).toContain('files.AddFile(companion.name.split')
})

test('Blender 5.3 fixture becomes a renderable Three scene with its object hierarchy', async () => {
    const bytes = new Uint8Array(await readFile(new URL('./fixtures/blend-default-cube.blend', import.meta.url)))
    const parsed = await readBlend(bytes)
    expect(parsed.blenderVersion).toStartWith('5.3')
    const object = await blendSceneToObject(parsed)
    const meshes: T.Mesh[] = []
    object.traverse(node => { if (node instanceof T.Mesh) meshes.push(node) })
    expect(meshes).toHaveLength(1)
    expect(meshes[0].geometry.getAttribute('position').count).toBeGreaterThan(0)
    expect(meshes[0].geometry.index?.count).toBeGreaterThanOrEqual(36)
})

test('Blender files use a module worker and have an app-level size guard', async () => {
    const [preview, worker] = await Promise.all([
        readFile(new URL('../src/components/ai/chat/ModelPreview.tsx', import.meta.url), 'utf8'),
        readFile(new URL('../src/components/ai/chat/blendModelWorker.ts', import.meta.url), 'utf8'),
    ])
    expect(preview).toContain('new URL(\'./blendModelWorker.ts\', import.meta.url)')
    expect(worker).toContain('128 * 1024 * 1024')
    expect(worker).toContain('readBlend(')
})
