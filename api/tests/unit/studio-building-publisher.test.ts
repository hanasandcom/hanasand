import { expect, test } from 'bun:test'
import { insertStudioBuilding, prepareStudioBuilding } from '../../src/utils/db/studioBuildingPublisher.ts'

const model = { bytes: Buffer.from(JSON.stringify({ parts: [{ vertices: [Array(12).fill(0), Array(12).fill(1), Array(12).fill(2)], indices: [0, 1, 2] }] })), extension: '.json' as const }
const artwork = { bytes: Buffer.from([137,80,78,71,13,10,26,10]), extension: '.png' as const }
const input = () => ({ id: 'test-building', metadata: { name: 'Test', mesh: '{model_url}', triangles: 1, features: [], materials: [], bounds: { min: [0, 0, 0], max: [2, 2, 2] }, levels: { 1: { artwork: '{artwork_url}' } } }, model, artwork })

test('builds stable database asset URLs and validates content', () => {
    const first = prepareStudioBuilding(input())
    expect(first.assets.map(asset => asset.uuid)).toEqual(prepareStudioBuilding(input()).assets.map(asset => asset.uuid))
    expect(first.metadata.mesh).toBe(first.assets[0].url)
    expect(() => prepareStudioBuilding({ ...input(), id: '../../bad' })).toThrow()
    expect(() => prepareStudioBuilding({ ...input(), artwork: { ...artwork, bytes: Buffer.from('bad') } })).toThrow()
})

test('existing catalog entries are left untouched', async() => {
    const calls: string[] = []
    const query = async(sql: string) => { calls.push(sql); return { rows: sql.startsWith('SELECT id FROM studio_buildings') ? [{ id: 'test-building' }] : [] } }
    expect(await insertStudioBuilding(query as never, prepareStudioBuilding(input()))).toBe(false)
    expect(calls.some(sql => sql.startsWith('INSERT'))).toBe(false)
})
