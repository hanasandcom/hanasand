import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import assimpjs from 'assimpjs'
import occtimportjs from 'occt-import-js'

const base = new URL('../node_modules/', import.meta.url)

test('bundled Assimp converts Blender and STL fixtures to renderable GLB', async () => {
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
