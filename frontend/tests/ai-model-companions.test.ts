import { expect, test } from 'bun:test'
import { modelCompanions } from '../src/components/ai/chat/modelCompanions'

test('glTF uses only matching uploaded IDs and skips external and ambiguous references', async () => {
    const file = new File([JSON.stringify({
        buffers: [{ uri: 'geometry.bin' }],
        images: [{ uri: 'maps/copper%20tile.png' }, { uri: 'https://example.com/other.png' }, { uri: 'dup.png' }],
    })], 'tile.gltf')
    const loaded: string[] = []
    const files = await modelCompanions(file, [
        { name: 'geometry.bin', id: '123' }, { name: 'copper tile.png', id: '456' },
        { name: 'other.png', id: '789' }, { name: 'dup.png', id: 'one' }, { name: 'dup.png', id: 'two' },
    ], async (id, name) => { loaded.push(id); return new File([], name) })
    expect(loaded).toEqual(['123', '456'])
    expect(files.map(f => f.name)).toEqual(['geometry.bin', 'copper tile.png'])
})
