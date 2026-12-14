import { expect, mock, test } from 'bun:test'

const calls: { sql: string, params: unknown[] }[] = []
const query = async(sql: string, params: unknown[] = []) => {
    calls.push({ sql, params })
    return { rows: sql.includes('RETURNING id') ? [{ id: 'dispatch-post' }] : [] }
}
mock.module('#db', () => ({ withTransaction: (work: (query: typeof query) => Promise<unknown>) => work(query) }))
const { seedDispatchPost } = await import('../../src/utils/db/dispatchPostSeed.ts')

test('seeds a database-backed Dispatch Post using stable artwork and model URLs', async() => {
    await seedDispatchPost()
    const inserted = calls.find(call => call.sql.includes('INSERT INTO studio_buildings'))!
    expect(inserted.params[0]).toBe('dispatch-post')
    const entry = JSON.parse(inserted.params[1] as string)
    expect(entry.name).toBe('Dispatch Post')
    expect(entry.mesh).toBe('/api/studio/building-assets/d849fe60-7dce-5ca8-98d9-63bdcdde06fc.json')
    expect(entry.levels['1'].artwork).toBe('/api/studio/building-assets/b5561efd-5627-5e25-905d-c41ce2f9eef3.png')
    expect(entry.levels['1'].upgradeCost).toBe('600,000 wood and 600,000 wheat')
    expect(entry.levels['1'].upgradeTime).toBe('5 min')
    expect(calls.filter(call => call.sql.includes('INSERT INTO studio_building_assets'))).toHaveLength(2)
})
