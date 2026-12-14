import { expect, mock, test } from 'bun:test'
import pg from 'pg'

const connectionString = process.env.DISPATCH_STUDIO_TEST_DATABASE_URL

;(connectionString ? test : test.skip)('Studio schema seeds the post once and preserves curated changes on restart', async() => {
    const client = new pg.Client({ connectionString })
    await client.connect()
    try {
        mock.module('#db', () => ({ queryOnce: (sql, params) => client.query(sql, params), withTransaction: async work => { await client.query('BEGIN'); try { const result = await work((sql, params) => client.query(sql, params)); await client.query('COMMIT'); return result } catch (error) { await client.query('ROLLBACK'); throw error } } }))
        const { default: ensureStudioSchema } = await import('../../src/utils/db/studioSchema.ts')
        await ensureStudioSchema()
        let row = await client.query('SELECT data FROM studio_buildings WHERE id = $1', ['dispatch-post'])
        expect(row.rows).toHaveLength(1)
        expect(row.rows[0].data.name).toBe('Dispatch Post')
        expect(row.rows[0].data.mesh).toBe('/api/studio/building-assets/d849fe60-7dce-5ca8-98d9-63bdcdde06fc.json')
        expect((await client.query('SELECT count(*)::int AS count FROM studio_building_assets')).rows[0].count).toBe(2)
        await client.query('UPDATE studio_buildings SET data=jsonb_set(data, $1::text[], $2::jsonb) WHERE id=$3', [['name'], JSON.stringify('Curated Post'), 'dispatch-post'])
        await ensureStudioSchema()
        row = await client.query('SELECT data FROM studio_buildings WHERE id = $1', ['dispatch-post'])
        expect(row.rows).toHaveLength(1)
        expect(row.rows[0].data.name).toBe('Curated Post')
    } finally {
        await client.end()
    }
})
