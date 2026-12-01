import { expect, test } from 'bun:test'
import { materialAreas } from '../src/app/studio/materialAreas'

test('sums indexed triangle areas by material', () => {
    const triangle = { material: 'stone', vertices: [[0, 0, 0], [3, 0, 0], [0, 4, 0]], indices: [0, 1, 2] }
    expect(materialAreas([triangle, triangle, { ...triangle, material: 'timber' }])).toEqual({ stone: 12, timber: 6 })
})
