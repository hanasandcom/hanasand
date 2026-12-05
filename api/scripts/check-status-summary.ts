import assert from 'node:assert/strict'
import { mock } from 'bun:test'
let queries = 0
// Keep this unit check independent of the public status feed.
globalThis.fetch = (async() => { throw new Error('Public feed unavailable in this test') }) as typeof fetch
mock.module('#db', () => ({ withTransaction: () => { throw new Error('Summary must not load history') }, default: async (sql: string) => {
    if (sql.startsWith('CREATE TABLE')) return { rows: [] }
    queries++
    assert(sql.includes('FROM service_status_snapshots'))
    assert(sql.includes('id LIKE \'check:%\''))
    assert(!sql.includes('FROM service_monitor_results'))
    assert(!sql.includes('90 days') && !sql.includes('Window') && !sql.includes('LAG('))
    return { rows: [] }
} }))
const { default: getStatus } = await import('../src/handlers/status/get.ts')
let payload: { overall: string, monitoring: string, checks: unknown[], history: unknown[], incidents: unknown[] } | undefined
await getStatus({ query: { summary: 'true' } } as never, { header() {}, send(value: typeof payload) { payload = value } } as never)
assert.equal(queries, 1, 'Current status must not compute history or incidents')
assert(payload && payload.checks.length === 0 && payload.overall === 'unknown' && payload.monitoring === 'unavailable', 'Missing monitoring must not fabricate an outage or checks')
assert.deepEqual(payload.history, [])
assert.deepEqual(payload.incidents, [])
console.log('Current status uses one bounded query and preserves missing-monitor visibility.')
