import { expect, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import assimpjs from 'assimpjs'
import occtimportjs from 'occt-import-js'
import { readBlend } from '@arcue/blend'
import { blendSceneToObject } from '../src/components/ai/chat/blendModelScene'
import { parseConvertedModel } from '../src/components/ai/chat/ModelPreview'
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

test('uploaded tetrahedron OBJ imports into renderable geometry', async () => {
    const importer = await assimpjs()
    const source = new importer.FileList()
    source.AddFile('tetrahedron.obj', Buffer.from([
        'v 1 1 1', 'v -1 -1 1', 'v -1 1 -1', 'v 1 -1 -1',
        'f 1 3 2', 'f 1 2 4', 'f 1 4 3', 'f 2 3 4', '',
    ].join('\n')))
    const result = importer.ConvertFileList(source, 'glb2')
    expect(result.IsSuccess()).toBe(true)
    expect(result.FileCount()).toBeGreaterThan(0)
    const object = await parseConvertedModel({ glb: result.GetFile(0).GetContent().slice().buffer })
    const meshes: T.Mesh[] = []
    object.traverse(node => { if (node instanceof T.Mesh) meshes.push(node) })
    expect(meshes).toHaveLength(1)
    expect(meshes[0].geometry.getAttribute('position').count).toBeGreaterThanOrEqual(12)
    expect(meshes[0].geometry.index?.count).toBeGreaterThanOrEqual(12)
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

test('textured glTF companions survive conversion and render through the GLB preview path', async () => {
    const { converted, companions } = await texturedGltfConversion()
    const originalBitmap = globalThis.createImageBitmap
    globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} }) as ImageBitmap
    try {
        const object = await parseConvertedModel({ glb: converted }, companions)
        const meshes: T.Mesh[] = []
        object.traverse(node => { if (node instanceof T.Mesh) meshes.push(node) })
        expect(meshes).toHaveLength(1)
        const material = meshes[0].material as T.MeshStandardMaterial
        expect(material.map?.isTexture).toBe(true)
        expect((material.map?.image as { width: number }).width).toBe(1)
        expect(object.userData.previewWarnings).toEqual([])
    } finally {
        globalThis.createImageBitmap = originalBitmap
    }
})

test('textured GLB inputs retain their companion texture in the interactive scene', async () => {
    const { converted, companions } = await texturedGltfConversion()
    const importer = await assimpjs()
    const source = new importer.FileList()
    source.AddFile('textured.glb', new Uint8Array(converted))
    for (const companion of companions) {
        source.AddFile(companion.name, new Uint8Array(await companion.arrayBuffer()))
    }
    const result = importer.ConvertFileList(source, 'glb2')
    expect(result.IsSuccess()).toBe(true)
    const originalBitmap = globalThis.createImageBitmap
    globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} }) as ImageBitmap
    try {
        const object = await parseConvertedModel({ glb: result.GetFile(0).GetContent().slice().buffer }, companions)
        const meshes: T.Mesh[] = []
        object.traverse(node => { if (node instanceof T.Mesh) meshes.push(node) })
        expect(meshes).toHaveLength(1)
        expect((meshes[0].material as T.MeshStandardMaterial).map?.isTexture).toBe(true)
    } finally {
        globalThis.createImageBitmap = originalBitmap
    }
})

test('a missing glTF texture names the missing companion while retaining geometry', async () => {
    const { converted } = await texturedGltfConversion()
    const originalBitmap = globalThis.createImageBitmap
    const originalWarn = console.warn
    globalThis.createImageBitmap = async () => ({ width: 1, height: 1, close() {} }) as ImageBitmap
    console.warn = () => {}
    try {
        const object = await parseConvertedModel({ glb: converted })
        const meshes: T.Mesh[] = []
        object.traverse(node => { if (node instanceof T.Mesh) meshes.push(node) })
        expect(meshes).toHaveLength(1)
        expect(object.userData.previewWarnings).toEqual([
            'Texture "checker.png" is missing from the uploaded files; the model is shown without it.',
        ])
    } finally {
        globalThis.createImageBitmap = originalBitmap
        console.warn = originalWarn
    }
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

async function texturedGltfConversion() {
    const importer = await assimpjs()
    const geometry = Buffer.alloc(68)
    const positions = [-1, -1, 0, 1, -1, 0, 0, 1, 0]
    const uv = [0, 0, 1, 0, .5, 1]
    positions.forEach((value, index) => geometry.writeFloatLE(value, index * 4))
    uv.forEach((value, index) => geometry.writeFloatLE(value, 36 + index * 4))
    ;[0, 1, 2].forEach((value, index) => geometry.writeUInt16LE(value, 60 + index * 2))
    const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/l2sAAAAASUVORK5CYII=',
        'base64',
    )
    const model = {
        asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] }],
        materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 } }],
        textures: [{ source: 0 }], images: [{ uri: 'checker.png' }],
        buffers: [{ uri: 'geometry.bin', byteLength: geometry.byteLength }],
        bufferViews: [
            { buffer: 0, byteLength: 36 },
            { buffer: 0, byteOffset: 36, byteLength: 24 },
            { buffer: 0, byteOffset: 60, byteLength: 6 },
        ],
        accessors: [
            { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [-1, -1, 0], max: [1, 1, 0] },
            { bufferView: 1, componentType: 5126, count: 3, type: 'VEC2' },
            { bufferView: 2, componentType: 5123, count: 3, type: 'SCALAR' },
        ],
    }
    const source = new importer.FileList()
    source.AddFile('model.gltf', Buffer.from(JSON.stringify(model)))
    source.AddFile('geometry.bin', geometry)
    source.AddFile('checker.png', png)
    const result = importer.ConvertFileList(source, 'glb2')
    expect(result.IsSuccess()).toBe(true)
    const converted = result.GetFile(0).GetContent().slice().buffer
    return {
        converted,
        companions: [new File([geometry], 'geometry.bin'), new File([png], 'checker.png')],
    }
}

test('black CAD faces remain distinguishable against the preview background', async () => {
    const object = await parseConvertedModel({ meshes: [{
        attributes: { position: { array: [0,0,0,1,0,0,0,1,0] } }, index: { array: [0,1,2] }, color: [0,0,0],
    }] })
    const mesh = object.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>
    expect(mesh.material.color.r).toBeGreaterThan(.1)
    mesh.geometry.dispose()
    mesh.material.dispose()
})
