import { expect, test } from 'bun:test'
import { previousPreviewTarget, previewTarget } from '../src/components/ai/chat/openModelPreview'

test('direct preview chooses the attached mesh without guessing between multiple models', () => {
    const mesh = new File(['v 0 0 0'], 'shape.OBJ')
    expect(previewTarget('Preview this synthetic tetrahedron.', [mesh])).toBe(mesh)
    expect(previewTarget('Count the vertices.', [mesh])).toBeUndefined()
    expect(previewTarget('Preview both.', [mesh, mesh])).toBeUndefined()
    expect(previewTarget('Preview it.', [])).toBeUndefined()
})

test('reopens a previous model only for an unambiguous preview request', () => {
    const mesh = { name: 'ship.obj', type: '' }
    const other = { name: 'boat.stl', type: '' }
    expect(previousPreviewTarget('Open the interactive 3D preview of my uploaded OBJ', [mesh])).toBe(mesh)
    expect(previousPreviewTarget('Could you preview it?', [mesh])).toBe(mesh)
    expect(previousPreviewTarget('Open VG', [mesh])).toBeUndefined()
    expect(previousPreviewTarget('Show my VMs', [mesh])).toBeUndefined()
    expect(previousPreviewTarget('Preview the model', [mesh, other])).toBeUndefined()
    expect(previousPreviewTarget('Preview boat.stl', [mesh, other])).toBe(other)
})
