import { expect, test } from 'bun:test'
import { previewTarget } from '../src/components/ai/chat/openModelPreview'

test('direct preview chooses the attached mesh without guessing between multiple models', () => {
    const mesh = new File(['v 0 0 0'], 'shape.OBJ')
    expect(previewTarget('Preview this synthetic tetrahedron.', [mesh])).toBe(mesh)
    expect(previewTarget('Count the vertices.', [mesh])).toBeUndefined()
    expect(previewTarget('Preview both.', [mesh, mesh])).toBeUndefined()
    expect(previewTarget('Preview it.', [])).toBeUndefined()
})
