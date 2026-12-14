import { beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'
let ready = true, authorized = true, administrator = true, pendingCount = 0, rollupsReady = true
let statements: string[], parameters: any[][], pageRows: any[]
const query = async (sql: string, params: any[] = []): Promise<any> => {
    statements.push(sql); parameters.push(params)
    if (sql.includes('AS cursor_time')) return { rows: pageRows }
    if (sql.includes('FROM events WHERE ingestion_id=\'logs\' AND processing_status=\'pending\' LIMIT 10001')) return { rows: [{ count: pendingCount, oldest_queued_at: pendingCount ? '2026-09-19T14:49:32.311Z' : null }] }
    if (sql.includes('processing_status = \'skipped\'')) return { rows: [{ count: 0 }] }
    if (sql.startsWith('SELECT payload, last_error')) return { rows: [{ payload: { remaining: 3000, processed: 1000, total: 4000, rate: 50, estimated_seconds: 60 }, last_error: null }] }
    if (sql.startsWith('SELECT name, updated_at')) return { rows: [{ name: 'service_logs', last_error: null }] }
    if (sql.startsWith('SELECT ready, last_error')) return { rows: [{ ready, counts_ready: rollupsReady }] }
    if (sql.startsWith('SELECT severity, SUM(count)::int AS count FROM (')) return { rows: [{ severity: 'high', count: 4 }] }
    if (sql.startsWith('SELECT severity, COUNT(*)::int AS count FROM log_dimensions')) return { rows: [{ severity: 'high', count: 3 }] }
    if (sql.startsWith('SELECT normalized->>\'severity\' AS severity, COUNT(*)::int AS count')) return { rows: [{ severity: 'critical', count: 2 }] }
    if (sql.includes('GROUP BY 1, 2')) return { rows: [{ severity: 'high', service: 'api', count: 4 }, { severity: 'low', service: 'api', count: 6 }] }
    return { rows: [] }
}
mock.module('#db', () => ({ default: query, isTransientDatabaseError: () => false, withTransaction: async (work: any) => work(query) }))
mock.module('../../src/utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: authorized }) }))
mock.module('../../src/utils/auth/organizationPageAccess.ts', () => ({ default: async () => ({ valid: administrator }) }))
const { searchLogs } = await import('../../src/handlers/logs/search.ts')
const app = Fastify()
app.get('/logs/search', searchLogs)
beforeEach(() => { ready = authorized = administrator = true; pendingCount = 0; rollupsReady = true; statements = []; parameters = []; pageRows = [] })
test('dashboard uses one exact compact grouping scan after complete backfill', async () => {
    const response = await app.inject('/logs/search?stats=1&service=api&severity=high,critical')
    expect(response.statusCode).toBe(200)
    expect(response.json().processing.catchup).toMatchObject({ remaining: 3000, estimated_seconds: 60 })
    expect(response.json().counts).toEqual([{ severity: 'high', count: 4 }, { severity: 'low', count: 6 }])
    expect(response.json().services).toEqual([{ service: 'api', count: 10 }])
    const groups = statements.filter(sql => sql.includes('GROUP BY'))
    expect(groups).toHaveLength(1)
    expect(groups[0]).toContain('FROM log_dimensions events')
    expect(groups[0]).toContain('o.status = \'active\'')
    expect(groups[0]).toContain('severity IN (\'high\', \'critical\')')
    expect(groups[0]).toContain('service = $2')
    expect(groups[0]).not.toContain('LIMIT')
})
test('incomplete backfill retains exact original-table counters', async () => {
    ready = false
    expect((await app.inject('/logs/search?stats=1')).statusCode).toBe(200)
    expect(statements.some(sql => sql.includes('FROM log_dimensions events'))).toBe(false)
    expect(statements.find(sql => sql.includes('GROUP BY'))).toContain('normalized->>\'severity\'')
})
test('basic JSON search and arbitrary KQL predicates keep the full-data fallback', async () => {
    for (const suffix of ['search=needle', 'kql=' + encodeURIComponent('Logs | where UserId == "alice"'), 'kql=' + encodeURIComponent('Logs | where RuleId == "process.recon.whoami.v1"')]) {
        statements = []
        expect((await app.inject('/logs/search?stats=1&' + suffix)).statusCode).toBe(200)
        expect(statements.some(sql => sql.includes('FROM log_dimensions events'))).toBe(false)
        expect(statements.filter(sql => sql.includes('GROUP BY'))).toHaveLength(1)
    }
})
test('KQL table/time/severity filters use equivalent projection fields and parameters', async () => {
    const kql = 'ProcessLogs | where Severity == "high" and TimeGenerated > ago(1h) | take 1'
    expect((await app.inject('/logs/search?stats=1&kql=' + encodeURIComponent(kql))).statusCode).toBe(200)
    const group = statements.findIndex(sql => sql.includes('GROUP BY'))
    expect(statements[group]).toContain('log_type = $1')
    expect(statements[group]).toContain('severity = $2')
    expect(parameters[group]).toEqual(['ProcessLogs', 'high', 3600, 24])
    expect(statements[group]).not.toContain('LIMIT 1')
})
test('reporting queries retain administrator authorization on every request', async () => {
    authorized = false
    expect((await app.inject('/logs/search?stats=1')).statusCode).toBe(401)
    authorized = true; administrator = false
    expect((await app.inject('/logs/search?stats=1')).statusCode).toBe(403)
    expect(statements).toHaveLength(0)
})

test('basic search stays literal and parameterized for rows and exact full-data counts', async () => {
    for (const search of ['whoami', '%', '_', '\\', '!', 'a', 'xy', 'needle\' OR 1=1 --']) {
        statements = []; parameters = []
        const response = await app.inject('/logs/search?stats=1&search=' + encodeURIComponent(search))
        expect(response.statusCode).toBe(200)
        const selected = statements.findIndex(sql => sql.startsWith('SELECT id, normalized'))
        const grouped = statements.findIndex(sql => sql.includes('GROUP BY'))
        for (const index of [selected, grouped]) {
            expect(statements[index]).toContain('translate(lower(normalized::text), \' \', \'0\') LIKE \'%\' ||')
            expect(statements[index]).toContain('ESCAPE \'!\' OR translate(lower(normalized::text), \' \', \'0\') LIKE')
            expect(statements[index]).toContain('strpos(lower(COALESCE(normalized->>\'message\', \'\')), lower($2::text)) > 0')
            expect(parameters[index]).toEqual([24, search])
            expect(statements[index]).toContain('o.status = \'active\'')
        }
        expect(statements[grouped]).not.toContain('LIMIT')
    }
    statements = []
    expect((await app.inject('/logs/search?search=')).statusCode).toBe(200)
    expect(statements.some(sql => sql.includes('LIKE'))).toBe(false)
})

test('realtime search defaults to one hour and skips processor metadata queries', async () => {
    const response = await app.inject('/logs/search?realtime=1')
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ hours: 1, processing: null, counts: [], services: [], total_events: 4 })
    const eventQuery = statements.find(sql => sql.startsWith('SELECT id, normalized'))
    expect(eventQuery).toContain('normalized->>\'severity\' IN (\'high\', \'critical\')')
    expect(statements.some(sql => sql.startsWith('SELECT name, updated_at'))).toBe(false)
    expect(statements.some(sql => sql.startsWith('SELECT payload, last_error'))).toBe(false)
    expect(statements.some(sql => sql.includes('FROM log_process_queue'))).toBe(false)
})

test('realtime totals share the rollup projection and preserve the exact-search fallback', async () => {
    const rolled = await app.inject('/logs/search?realtime=1')
    expect(rolled.json().total_events).toBe(4)
    const rollup = statements.find(sql => sql.startsWith('SELECT severity, SUM(count)::int AS count FROM ('))
    expect(rollup).toContain('FROM log_counts events')
    expect(rollup).toContain('GROUP BY 1')
    expect(rollup).toContain('o.status = \'active\'')
    expect(rollup).toContain('severity IN (\'high\', \'critical\')')
    expect(rollup).toContain('event_timestamp >= NOW() - $1 * INTERVAL \'1 hour\'')

    statements = []; parameters = []
    const exact = await app.inject('/logs/search?realtime=1&search=phrase')
    expect(exact.json().total_events).toBe(2)
    expect(statements.some(sql => sql.startsWith('SELECT ready, last_error'))).toBe(false)
    const exactCounts = statements.findIndex(sql => sql.startsWith('SELECT normalized->>\'severity\' AS severity, COUNT(*)::int AS count'))
    expect(statements[exactCounts]).toContain('strpos')
    expect(statements[exactCounts]).toContain('o.status = \'active\'')
    expect(statements[exactCounts]).toContain('normalized->>\'severity\' IN (\'high\', \'critical\')')
    expect(parameters[exactCounts]).toEqual([1, 'phrase'])
})

test('realtime totals use exact projected dimensions while rollups are unavailable', async () => {
    rollupsReady = false
    const response = await app.inject('/logs/search?realtime=1')
    expect(response.json().total_events).toBe(3)
    const counts = statements.find(sql => sql.startsWith('SELECT severity, COUNT(*)::int AS count FROM log_dimensions'))
    expect(counts).toContain('o.status = \'active\'')
    expect(counts).toContain('severity IN (\'high\', \'critical\')')
    expect(statements.some(sql => sql.startsWith('SELECT severity, SUM(count)::int AS count FROM ('))).toBe(false)
})

test('realtime pagination loads 100 initially then caps cursor pages at 50', async () => {
    const query = new URLSearchParams({ realtime: '1', paginate: '1', hql: 'Logs | take 100' })
    pageRows = Array.from({ length: 101 }, (_, index) => ({ id: `event-${index}`, normalized: { severity: 'high' }, event_timestamp: '2026-09-19T14:00:00Z', organization_id: 'org-1', cursor_time: '2026-09-19T14:00:00Z' }))
    const response = await app.inject('/logs/search?' + query)
    expect(response.statusCode).toBe(200)
    expect(response.json()).toMatchObject({ limit: 100, total_events: 4 })
    expect(statements.find(sql => sql.includes('cursor_time'))).toContain('LIMIT 101')
    expect(statements.find(sql => sql.includes('FROM log_counts events'))).toContain('severity IN (\'high\', \'critical\')')

    const cursor = response.json().next_cursor
    expect(cursor).toBeTruthy()
    pageRows = Array.from({ length: 51 }, (_, index) => ({ id: `next-${index}`, normalized: { severity: 'high' }, event_timestamp: '2026-09-19T13:00:00Z', organization_id: 'org-1', cursor_time: '2026-09-19T13:00:00Z' }))
    const next = await app.inject('/logs/search?' + new URLSearchParams({ ...Object.fromEntries(query), cursor }))
    expect(next.statusCode).toBe(200)
    expect(next.json()).toMatchObject({ limit: 50 })
    expect(statements.filter(sql => sql.includes('cursor_time')).at(-1)).toContain('LIMIT 51')
    expect(next.json()).not.toHaveProperty('total_events')
    expect(statements.filter(sql => sql.includes('FROM log_counts events'))).toHaveLength(1)
})

test('processing status exposes bounded pending command counts and their oldest receipt', async () => {
    pendingCount = 10001
    const response = await app.inject('/logs/search')
    expect(response.statusCode).toBe(200)
    expect(response.json().processing.pending_commands).toEqual({ count: 10000, has_more: true, oldest_queued_at: '2026-09-19T14:49:32.311Z' })
    pendingCount = 0
    expect((await app.inject('/logs/search')).json().processing.pending_commands).toEqual({ count: 0, has_more: false, oldest_queued_at: null })
})

test('HQL and legacy KQL links compile to the same parameterized query', async () => {
    const query = 'ProcessLogs | where Severity == "high" | take 10'
    const results: Array<{ sql: string, params: unknown[] }> = []
    for (const name of ['hql', 'kql']) {
        statements = []; parameters = []
        expect((await app.inject('/logs/search?' + name + '=' + encodeURIComponent(query))).statusCode).toBe(200)
        const index = statements.findIndex(sql => sql.startsWith('SELECT id, normalized'))
        results.push({ sql: statements[index], params: parameters[index] })
    }
    expect(results[0]).toEqual(results[1])
})


test('ordinary dashboard filters sum maintained buckets plus exact boundary rows', async () => {
    expect((await app.inject('/logs/search?stats=1&service=api')).statusCode).toBe(200)
    const grouped = statements.find(sql => sql.includes('GROUP BY'))
    expect(grouped).toContain('FROM log_counts events')
    expect(grouped).toContain('bucket_seconds = 3600')
    expect(grouped).toContain('bucket_seconds = 60')
    expect(grouped).toContain('FROM log_dimensions events')
    expect(grouped).toContain('INTERVAL \'1 minute\'')
})

test('unready rollups preserve exact compact counts', async () => {
    rollupsReady = false
    expect((await app.inject('/logs/search?stats=1&service=api')).statusCode).toBe(200)
    const grouped = statements.find(sql => sql.includes('GROUP BY'))
    expect(grouped).toContain('FROM log_dimensions events')
    expect(grouped).not.toContain('FROM log_counts ')
})
