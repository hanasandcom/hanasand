import * as T from 'three'
import type { BlendMaterial, BlendScene } from '@arcue/blend'

async function makeMaterial(item: BlendMaterial, scene: BlendScene) {
    const material = new T.MeshStandardMaterial({
        color: new T.Color().setRGB(...item.baseColor.slice(0, 3) as [number, number, number], T.LinearSRGBColorSpace),
        metalness: item.metallic,
        roughness: item.roughness,
        transparent: item.alphaMode === 'blend',
        opacity: item.baseColor[3],
        alphaTest: item.alphaMode === 'mask' ? item.alphaCutoff : 0,
        side: item.doubleSided ? T.DoubleSide : T.FrontSide,
        emissive: new T.Color().setRGB(...item.emissive, T.LinearSRGBColorSpace),
    })
    if (item.baseColorTexture) {
        const reference = item.baseColorTexture
        const image = scene.images[reference.image]
        if (image?.packed) {
            const bitmap = await createImageBitmap(new Blob([image.packed.slice().buffer as ArrayBuffer]))
            const texture = new T.Texture(bitmap)
            texture.colorSpace = reference.colorSpace === 'srgb' ? T.SRGBColorSpace : T.LinearSRGBColorSpace
            texture.flipY = false
            texture.wrapS = reference.wrapU === 'clamp' ? T.ClampToEdgeWrapping :
                reference.wrapU === 'mirror' ? T.MirroredRepeatWrapping : T.RepeatWrapping
            texture.wrapT = reference.wrapV === 'clamp' ? T.ClampToEdgeWrapping :
                reference.wrapV === 'mirror' ? T.MirroredRepeatWrapping : T.RepeatWrapping
            if (reference.transform) {
                texture.offset.fromArray(reference.transform.offset)
                texture.repeat.fromArray(reference.transform.scale)
                texture.rotation = reference.transform.rotation
            }
            texture.needsUpdate = true
            material.map = texture
        }
    }
    return material
}

async function makeMesh(scene: BlendScene, meshIndex: number) {
    const source = scene.meshes[meshIndex]
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(source.positions, 3))
    if (source.normals.length) geometry.setAttribute('normal', new T.BufferAttribute(source.normals, 3))
    if (source.uvs[0]) geometry.setAttribute('uv', new T.BufferAttribute(source.uvs[0].values, 2))
    if (source.colors) geometry.setAttribute('color', new T.BufferAttribute(source.colors, 4))
    geometry.setIndex(new T.BufferAttribute(source.indices, 1))
    const materialIndexes = [...new Set(source.groups.map(group => group.material))]
    if (!materialIndexes.length) materialIndexes.push(0)
    const materials = await Promise.all(materialIndexes.map(index => scene.materials[index]
        ? makeMaterial(scene.materials[index], scene) : Promise.resolve(new T.MeshStandardMaterial({ color: '#9ab7ce' }))))
    if (source.colors) materials.forEach((material, index) => {
        material.vertexColors = scene.materials[materialIndexes[index]]?.vertexColors.baseColor === 'multiply'
    })
    const slotByIndex = new Map(materialIndexes.map((index, slot) => [index, slot]))
    for (const group of source.groups) {
        const slot = slotByIndex.get(group.material)
        if (slot !== undefined) geometry.addGroup(group.start * 3, group.triangleCount * 3, slot)
    }
    if (!source.normals.length) geometry.computeVertexNormals()
    return new T.Mesh(geometry, materials)
}

export async function blendSceneToObject(scene: BlendScene) {
    const objects: T.Object3D[] = []
    const root = new T.Group()
    for (const node of scene.nodes) {
        const object = new T.Group()
        object.name = node.name
        object.position.fromArray(node.translation)
        object.quaternion.fromArray(node.rotation)
        object.scale.fromArray(node.scale)
        if (node.kind === 'mesh' && node.mesh !== null && !node.hidden) object.add(await makeMesh(scene, node.mesh))
        if (node.parent >= 0 && objects[node.parent]) objects[node.parent].add(object)
        else root.add(object)
        objects.push(object)
    }
    return root
}
