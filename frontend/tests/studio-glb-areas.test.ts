import { expect, test } from 'bun:test'
import * as THREE from 'three'
import { sceneMaterialAreas } from '../src/app/studio/glbPreview'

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
