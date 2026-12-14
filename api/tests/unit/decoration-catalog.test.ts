import { expect, mock, test } from 'bun:test'

const calls: { sql: string, params: unknown[] }[] = []
const query = async(sql: string, params: unknown[] = []) => {
    calls.push({ sql, params })
    return { rows: sql.includes('RETURNING id') ? [{ id: 'inserted' }] : [] }
}
mock.module('#db', () => ({ withTransaction: (work: (query: typeof query) => Promise<unknown>) => work(query) }))
const { seedDecorations } = await import('../../src/utils/db/decorationSeed.ts')

test('seeds four decorations with their own model and artwork', async() => {
    await seedDecorations()
    const entries = calls.filter(call => call.sql.includes('INSERT INTO studio_buildings'))
    expect(entries.map(call => call.params[0])).toEqual(['stone-statue', 'hero-statue', 'small-tree', 'flower-bed'])
    for (const entry of entries) {
        const data = JSON.parse(entry.params[1] as string)
        expect(data.buildingType).toBe('decoration')
        expect(data.features).toContain(['stone-statue', 'hero-statue'].includes(entry.params[0] as string) ? '2 × 2 tile footprint' : 'One-tile footprint')
        expect(data.mesh).toMatch(/^\/api\/studio\/building-assets\/.+\.glb$/)
        expect(data.levels['1'].artwork).toMatch(/^\/api\/studio\/building-assets\/.+\.png$/)
        expect(data.triangles).toBeGreaterThan(0)
    }
    expect(calls.filter(call => call.sql.includes('INSERT INTO studio_building_assets'))).toHaveLength(44)
})
