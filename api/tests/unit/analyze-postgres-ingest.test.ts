import { expect, mock, test } from 'bun:test'
mock.module('#constants', () => ({ default: {} }))
const unexpectedQuery = async () => { throw new Error('Unexpected database access') }
mock.module('#db', () => ({ default: unexpectedQuery, identityQueryOnce: unexpectedQuery, isTransientDatabaseError: () => false, withTransaction: async (fn: () => unknown) => fn() }))
const { analyzePostgresBatch } = await import('../../src/utils/events/analyzePostgresBatch.ts')
const { postgresReceipt, postgresRuleId, postgresDefinition } = await import('../../src/utils/events/analyzePostgres.ts')
const { normalizeBuiltinDefinition } = await import('../../src/handlers/events.ts')
import { fixture } from '../analyze-postgres-fixtures.ts'

function database(options: { enabled?: boolean, existing?: boolean, fail?: string, customKeep?: boolean, detector?: boolean, definition?: any } = {}) {
    const receipts = new Set<string>(), summaries: any[] = []
    let recent: any[] = [], dropped = 0
    const query: any = async (sql: string, params: any[] = []) => {
        if (options.fail && sql.includes(options.fail)) throw new Error('write failed')
        if (sql.includes('FROM rules') && !sql.includes('JOIN organizations')) return { rows: options.customKeep || options.detector ? [{ rule_id: 'fixture-protection', source: 'owned', enabled: true,
            definition: { stage: options.detector ? 'detect' : 'analyze', action: 'keep', conditions: [{ path: 'service', operator: 'equals', value: 'hanasand_database' }] } }] : [] }
        if (sql.includes('FROM rules')) return { rows: options.enabled === false ? [] : [{ organization_id: 'platform', version: '1', definition: options.definition || postgresDefinition }] }
        if (sql.startsWith('SELECT key')) return { rows: params[2].filter((key: string) => receipts.has(key)).map((key: string) => ({ key })) }
        if (sql.startsWith('SELECT recent')) return { rows: [{ recent }] }
        if (sql.startsWith('UPDATE log_postgres_session_state SET recent')) recent = JSON.parse(params[1])
        if (sql.startsWith('SELECT id FROM events WHERE id=ANY')) return { rows: options.existing ? params[0].map((id: string) => ({ id })) : [] }
        if (sql.startsWith('INSERT INTO events(')) summaries.push(JSON.parse(params[6]))
        if (sql.startsWith('INSERT INTO log_analyze_receipts')) {
            const added = params[0].filter((key: string) => !receipts.has(key)); added.forEach((key: string) => receipts.add(key))
            return { rows: added.map((key: string) => ({ key })), rowCount: added.length }
        }
        if (sql.includes('dropped_records=dropped_records')) dropped += params[1]
        return { rows: [], rowCount: 1 }
    }
    return { query, receipts, summaries, get dropped() { return dropped } }
}

test('transactional batch stores full evidence, records hits once and handles split retries', async () => {
    const db = database(), rows = fixture()
    expect(await analyzePostgresBatch(rows, db.query)).toEqual([])
    expect(db.summaries[0].metadata.lifecycle_records).toEqual(rows)
    expect(db.dropped).toBe(3)
    expect(await analyzePostgresBatch(rows, db.query)).toEqual([])
    expect(await analyzePostgresBatch(rows.slice(0, 1), db.query)).toEqual(rows.slice(0, 1))
    expect(await analyzePostgresBatch(rows.map(row => ({ ...row, metadata: Object.fromEntries(Object.entries(row.metadata!).reverse()) })), db.query)).toEqual([])
    expect(db.summaries).toHaveLength(1)
    expect(db.dropped).toBe(3)
    const changed = { ...rows[0], message: rows[0].message + ' suspicious' }
    expect(await analyzePostgresBatch([changed], db.query)).toEqual([changed])
})

test('a newly added Store exception also wins over existing retry receipts', async () => {
    const options = { customKeep: false }, db = database(options), rows = fixture()
    expect(await analyzePostgresBatch(rows, db.query)).toEqual([])
    options.customKeep = true
    expect(await analyzePostgresBatch(rows, db.query)).toEqual(rows)
    expect(db.dropped).toBe(3)
})

test('current original-field detections retain whole sessions and also protect replays', async () => {
    const options = { detector: true }, db = database(options), rows = fixture()
    expect(await analyzePostgresBatch(rows, db.query)).toEqual(rows)
    expect(db.receipts.size).toBe(0)
    options.detector = false
    expect(await analyzePostgresBatch(rows, db.query)).toEqual([])
    options.detector = true
    expect(await analyzePostgresBatch(rows, db.query)).toEqual(rows)
    expect(db.dropped).toBe(3)
})

test('disabled, incomplete, previously retained and failed sessions are not removed', async () => {
    const rows = fixture()
    expect(await analyzePostgresBatch(rows, database({ enabled: false }).query)).toEqual(rows)
    expect(await analyzePostgresBatch(rows, database({ existing: true }).query)).toEqual(rows)
    expect(await analyzePostgresBatch(rows, database({ customKeep: true }).query)).toEqual(rows)
    expect(await analyzePostgresBatch(rows.slice(1), database().query)).toEqual(rows.slice(1))
})

test('retain the entire batch when the rolling session count is abnormal', async () => {
    const db = database()
    const rows = Array.from({ length: 16 }, (_, index) => fixture(Date.now() - 55000 + index * 3000)
        .map(row => ({ ...row, sourceEventId: postgresReceipt(row), message: row.message.replace('[123]', `[${1000 + index}]`) }))).flat()
    expect(await analyzePostgresBatch(rows, db.query)).toEqual(rows)
    expect(db.summaries).toHaveLength(0)
})

test('retain abnormal rate including concurrent-instance state from previous batches', async () => {
    const db = database(), rows = fixture(Date.now() - 1500)
    expect(await analyzePostgresBatch(rows, db.query)).toEqual([])
    const burst = fixture(Date.now() - 500).map(row => ({ ...row, sourceEventId: postgresReceipt(row), message: row.message.replace('[123]', '[456]') }))
    expect(await analyzePostgresBatch(burst, db.query)).toEqual(burst)
    expect(db.summaries).toHaveLength(1)
})

test('summary and receipt failure must abort collector transaction', async () => {
    for (const fail of ['INSERT INTO events', 'INSERT INTO log_analyze_receipts', 'dropped_records=dropped_records']) {
        await expect(analyzePostgresBatch(fixture(), database({ fail }).query)).rejects.toThrow('write failed')
    }
})

test('persisted selectors can be edited and Keep remains available', () => {
    expect(normalizeBuiltinDefinition(postgresRuleId, postgresDefinition).definition).toEqual(postgresDefinition)
    expect(normalizeBuiltinDefinition(postgresRuleId, { ...postgresDefinition, action: 'keep' }).definition?.action).toBe('keep')
    expect(normalizeBuiltinDefinition(postgresRuleId, { ...postgresDefinition, conditions: [{ path: 'host', operator: 'equals', value: 'other' }] }).definition?.conditions).toEqual([{ path: 'host', operator: 'equals', value: 'other' }])
})

test('saved selectors and timing policy govern fresh sessions and complete replays', async () => {
    const policies = [
        {...postgresDefinition,conditions:[{path:'host',operator:'equals',value:'other'}]},
        {...postgresDefinition,conditions:[{path:'postgres_session.application',operator:'equals',value:'psql'}]},
        {...postgresDefinition,parameters:{...postgresDefinition.parameters,maxDurationMs:1}},
        {...postgresDefinition,parameters:{...postgresDefinition.parameters,maxAgeMs:1}},
        {...postgresDefinition,parameters:{}},
    ]
    for(const definition of policies) {
        const options={definition:postgresDefinition as any}, db=database(options), rows=fixture()
        expect(await analyzePostgresBatch(rows,db.query)).toEqual([])
        options.definition=definition
        expect(await analyzePostgresBatch(rows,db.query)).toEqual(rows)
        const fresh=fixture().map(row=>({...row,sourceEventId:postgresReceipt(row),message:row.message.replace('[123]','[456]')}))
        expect(await analyzePostgresBatch(fresh,db.query)).toEqual(fresh)
        expect(db.dropped).toBe(3)
    }
})

test('host and application changes are policy decisions, with full original evidence retained', async () => {
    const rows=fixture().map(row=>({...row,host:'other',message:row.message.replace('pg_isready','custom_probe')}))
    expect(await analyzePostgresBatch(rows,database().query)).toEqual(rows)
    const definition={...postgresDefinition,conditions:postgresDefinition.conditions.map(condition=>({...condition,value:condition.path==='host'?'other':condition.path==='postgres_session.application'?'custom_probe':condition.value}))}
    const db=database({definition})
    expect(await analyzePostgresBatch(rows,db.query)).toEqual([])
    expect(db.summaries[0].metadata.application).toBe('custom_probe')
    expect(db.summaries[0].metadata.lifecycle_records).toEqual(rows)
})


test('historical bursts obey saved cadence within and across batches', async () => {
    const definition={...postgresDefinition,parameters:{...postgresDefinition.parameters,maxAgeMs:31536000000}}
    const db=database({definition}), start=Date.now()-86400000
    const first=fixture(start), second=fixture(start+500).map(row=>({...row,sourceEventId:postgresReceipt(row),message:row.message.replace('[123]','[456]')}))
    expect(await analyzePostgresBatch([...first,...second],database({definition}).query)).toEqual([...first,...second])
    expect(await analyzePostgresBatch(first,db.query)).toEqual([])
    expect(await analyzePostgresBatch(second,db.query)).toEqual(second)
    expect(await analyzePostgresBatch(first,db.query)).toEqual(first)
    expect(db.dropped).toBe(3)
})
