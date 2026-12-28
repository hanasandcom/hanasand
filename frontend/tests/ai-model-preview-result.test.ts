import { expect, test } from 'bun:test'
import { modelPreviewInstruction } from '../src/components/ai/workbench/modelPreviewInstruction'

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
