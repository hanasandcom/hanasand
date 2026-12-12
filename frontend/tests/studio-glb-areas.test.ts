import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { sceneMaterialAreas } from '../src/app/studio/glbPreviewScene'

test('measures indexed grouped materials after parent scaling', () => {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0, 1, 1, 0], 3))
    geometry.setIndex([0, 1, 2, 1, 3, 2])
    geometry.addGroup(0, 3, 0)
    geometry.addGroup(3, 3, 1)
    const root = new THREE.Group()
    root.scale.set(2, 3, 1)
    root.add(new THREE.Mesh(geometry, [new THREE.MeshStandardMaterial({ name: 'Stone' }), new THREE.MeshStandardMaterial({ name: 'Wood' })]))
    expect(sceneMaterialAreas(root)).toEqual({ Stone: 3, Wood: 3 })
})

test('camera distance keeps bounds within the perspective view', async () => {
    const { fitDistance } = await import('../src/app/studio/glbPreview')
    const bounds = new THREE.Box3(new THREE.Vector3(-2, -1, -4), new THREE.Vector3(2, 3, 4))
    const center = bounds.getCenter(new THREE.Vector3())
    for (const direction of [new THREE.Vector3(0.5, 0.65, -1), new THREE.Vector3(1, 0.2, 0)]) {
        const camera = new THREE.PerspectiveCamera(39, 960 / 620, 0.01, 1000)
        camera.position.copy(center).addScaledVector(direction.clone().normalize(), fitDistance(bounds, direction, camera.fov, camera.aspect) * 1.02)
        camera.lookAt(center)
        camera.updateMatrixWorld()
        for (const x of [bounds.min.x, bounds.max.x]) for (const y of [bounds.min.y, bounds.max.y]) for (const z of [bounds.min.z, bounds.max.z]) {
            const projected = new THREE.Vector3(x, y, z).project(camera)
            expect(Math.abs(projected.x)).toBeLessThanOrEqual(1)
            expect(Math.abs(projected.y)).toBeLessThanOrEqual(1)
        }
    }
})
