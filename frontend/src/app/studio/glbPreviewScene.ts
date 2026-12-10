import * as THREE from 'three'

export function sceneMaterialAreas(root: THREE.Object3D): Record<string, number> {
    const areas: Record<string, number> = {}
    root.updateMatrixWorld(true)
    const a = new THREE.Vector3()
    const b = new THREE.Vector3()
    const c = new THREE.Vector3()
    root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        const geometry = object.geometry
        const positions = geometry.getAttribute('position')
        if (!positions) return
        const index = geometry.getIndex()
        const count = index?.count ?? positions.count
        const materials = Array.isArray(object.material)
            ? object.material
            : [object.material]
        const groups = Array.isArray(object.material)
            ? geometry.groups
            : [{ start: 0, count, materialIndex: 0 }]
        for (const group of groups) {
            const material = materials[group.materialIndex ?? 0]
            if (!material) continue
            const name = material.name || 'Material'
            let area = 0
            const end = Math.min(count, group.start + group.count)
            for (let i = group.start; i + 2 < end; i += 3) {
                const vertex = (n: number) => (index ? index.getX(n) : n)
                a.fromBufferAttribute(positions, vertex(i)).applyMatrix4(object.matrixWorld)
                b.fromBufferAttribute(positions, vertex(i + 1)).applyMatrix4(object.matrixWorld)
                c.fromBufferAttribute(positions, vertex(i + 2)).applyMatrix4(object.matrixWorld)
                area += b.sub(a).cross(c.sub(a)).length() / 2
            }
            areas[name] = (areas[name] ?? 0) + area
        }
    })
    return areas
}

export function disposeModel(root: THREE.Object3D) {
    const geometries = new Set<THREE.BufferGeometry>()
    const materials = new Set<THREE.Material>()
    const textures = new Set<THREE.Texture>()
    root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return
        geometries.add(object.geometry)
        const list = Array.isArray(object.material) ? object.material : [object.material]
        for (const material of list) {
            materials.add(material)
            for (const value of Object.values(material))
                if (value instanceof THREE.Texture) textures.add(value)
        }
    })
    geometries.forEach(geometry => geometry.dispose())
    materials.forEach(material => material.dispose())
    textures.forEach(texture => texture.dispose())
}
