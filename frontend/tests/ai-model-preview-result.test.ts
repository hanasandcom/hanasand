import { expect, test } from 'bun:test'
import { modelPreviewInstruction, viewerStatusOnly } from '../src/components/ai/workbench/modelPreviewInstruction'

test('preview prompt gives model the observed successful viewer result', () => {
    const instruction = modelPreviewInstruction('mesh.obj', 'Rendered in the interactive viewer. Triangles drawn: 4')
    expect(instruction).toContain('mesh.obj')
    expect(instruction).toContain('Rendered in the interactive viewer. Triangles drawn: 4')
    expect(instruction).toContain('Treat that result as authoritative')
})

test('preview prompt distinguishes a pending render from a failure', () => {
    const instruction = modelPreviewInstruction('mesh.obj', 'Still rendering. The result is unconfirmed.')
    expect(instruction).toContain('Still rendering. The result is unconfirmed.')
    expect(instruction).toContain('if rendering is unconfirmed, say so plainly')
})

test('only standalone viewer requests can omit historical chat and extracted files', () => {
    expect(viewerStatusOnly('Open the interactive 3D preview of my uploaded OBJ and tell me whether it rendered.')).toBe(true)
    expect(viewerStatusOnly('Preview ship.glb')).toBe(true)
    expect(viewerStatusOnly('Preview it and compare with the previous model')).toBe(false)
    expect(viewerStatusOnly('Show the mesh and count vertices')).toBe(false)
})
