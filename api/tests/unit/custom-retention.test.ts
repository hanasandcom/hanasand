import { beforeEach, expect, mock, test } from 'bun:test'
let reads = 0, writes: unknown[][] = [], insertSqls: string[] = [], receipts: unknown[][] = [], failed = false
let rules: any[] = []
const query = async (sql: string, params: any[] = []): Promise<any> => {
    if (sql.startsWith('SET LOCAL')) return { rows: [] }
    if (sql.includes('FROM rules r')) {
        reads++
        if (failed) throw new Error('Rule lookup unavailable')
        return { rows: rules.filter(rule => rule.organizationId === (params[0] || 'platform')) }
    }
    if (sql.includes('INSERT INTO events')) { writes.push(params); insertSqls.push(sql); return { rows: [{ id: 'event-test' }], rowCount: 1 } }
    if (sql.includes('INSERT INTO log_analyze_receipts')) { receipts.push(params); return { rows: [] } }
    throw new Error('Unexpected query')
}
mock.module('#db', () => ({ default: query, identityQueryOnce: query, isTransientDatabaseError: () => false, withTransaction: async (work: any) => work((sql: string, params: any[] = []) => query(sql, params)) }))
mock.module('../../src/utils/events/analyzeLog.ts', () => ({ analyzeMongoPing: async () => false, analyzeAccess: async () => false }))
const { default: recordLog, recordLogBatch } = await import('../../src/utils/logs/recordLog.ts')
const { customRetentionAction } = await import('../../src/utils/events/customRetention.ts')
const { normalizeLogEvent } = await import('../../src/utils/events/logEvent.ts')
const { authenticationAuditStoreRule, eventProtectionDefinition } = await import('../../src/utils/events/eventProtection.ts')
const drop = { source: 'owned', enabled: true, organizationId: 'org-a', definition: { stage: 'analyze', action: 'drop', conditions: [{ path: 'event_type', operator: 'equals', value: 'application' }] } }
const entry = { service: 'example', level: 'info' as const, message: 'heartbeat', metadata: { organizationId: 'org-a' } }
beforeEach(() => { reads = 0; writes = []; insertSqls = []; receipts = []; failed = false; rules = [structuredClone(drop)] })
test('new Analyze Drop rules match the same source fields in live logs and record hits', async () => {
    rules = [{ ...drop, id: 'custom.process.v1', version: '1', organization_id: 'org-a', definition: { ...drop.definition, conditions: [
        { path: 'source_vendor', operator: 'equals', value: 'Hanasand' },
        { path: 'source_product', operator: 'equals', value: 'Logs' },
        { path: 'event_type', operator: 'equals', value: 'process' },
        { path: 'action', operator: 'equals', value: 'exec' },
        { path: 'message', operator: 'regex', value: '^runc .*' },
    ] } }]
    const process = { service: 'audit', host: 'inspur', level: 'info' as const, message: 'runc init',
        sourceEventId: 'a'.repeat(64), metadata: { organizationId: 'org-a', process: { executable: '/runc' } } }
    expect(normalizeLogEvent({ ...process, id: process.sourceEventId, created_at: new Date() }).source_vendor).toBe('Hanasand')
    await recordLog(process)
    await recordLog(process)
    expect(writes).toHaveLength(0)
    expect(receipts).toHaveLength(2)
    expect(JSON.parse(receipts[0][0] as string)[0]).toMatchObject({ organization_id: 'org-a', rule_id: 'custom.process.v1' })
    expect(receipts[0][0]).toBe(receipts[1][0])
})
test('new matching events never reach storage; unmatched tenants and disabled rules retain events', async () => {
    await recordLog(entry)
    expect(writes).toHaveLength(0)
    await recordLog({ ...entry, metadata: { organizationId: 'org-b' } })
    expect(writes).toHaveLength(1)
    rules[0].enabled = false
    await recordLog(entry)
    expect(writes).toHaveLength(2)
})
test('retained service logs are written once as complete pending Events', async () => {
    rules = []
    const raw = { service: 'audit', host: 'inspur', level: 'info' as const, message: 'whoami', sourceEventId: 'audit:42',
        metadata: { organizationId: 'org-a', process: { executable: '/usr/bin/whoami' } } }
    await recordLog(raw)
    const sql = insertSqls[0]
    const [row] = JSON.parse(writes[0][0] as string)
    expect(sql).toContain('INSERT INTO events')
    expect(sql).not.toContain('service_logs')
    expect(sql).toContain('\'{}\'::jsonb,\'pending\'')
    expect(row.normalized).toMatchObject({ service: 'audit', message: 'whoami', metadata: raw.metadata })
    expect(row.id).toMatch(/^[a-f0-9]{64}$/)
})
test('the first matching Drop rule short-circuits later Drop rules', async () => {
    const first = { ...drop, id: 'custom.first.v1', version: '1', organization_id: 'org-a' }
    const second = { ...drop, id: 'custom.second.v1', version: '1', organization_id: 'org-a', definition: {
        ...drop.definition,
        conditions: [{ get path() { throw new Error('later Drop rule was evaluated') }, operator: 'equals' as const, value: 'must-not-be-evaluated' }],
    } }
    rules = [first, second]
    await recordLog(entry)
    expect(writes).toHaveLength(0)
    expect(receipts).toHaveLength(1)
    expect(JSON.parse(receipts[0][0] as string)[0]).toMatchObject({ rule_id: 'custom.first.v1' })
})
test('Store exceptions take precedence and a batch reads rules only once per tenant', async () => {
    rules.push({ ...drop, definition: { ...drop.definition, action: 'keep' } })
    await recordLogBatch([entry, entry, { ...entry, metadata: { organizationId: 'org-b' } }], query)
    expect(reads).toBe(2)
    expect(JSON.parse(writes[0][0] as string)).toHaveLength(3)
})
test('missing, malformed or non-analysis rules cannot drop events', () => {
    const event = { event_type: 'application' }
    for (const definition of [{ ...drop.definition, conditions: [] }, { ...drop.definition, stage: 'match' }, { ...drop.definition, action: 'invalid' }]) expect(customRetentionAction(event, [{ ...drop, definition }])).toBeUndefined()
    expect(customRetentionAction({ event_type: 'authentication' }, [drop])).toBeUndefined()
})
test('a failed lookup fails ingestion without acknowledging a lost log', async () => {
    failed = true
    await expect(recordLog(entry)).rejects.toThrow('Rule lookup unavailable')
    expect(writes).toHaveLength(0)
})

test('Drop selectors match regardless of event severity', () => {
    for (const severity of ['low', 'medium', 'high', 'critical', 'unknown', undefined, null]) expect(customRetentionAction({ event_type: 'application', severity }, [drop])).toBe('drop')
})

test('persisted protection Store rules can be disabled or edited and win over Drop rules', () => {
    const event = { event_type: 'application', severity: 'low', error: 'failure' }
    const protection = { source: 'hanasand', enabled: true, definition: structuredClone(eventProtectionDefinition) }
    expect(customRetentionAction(event, [drop, protection])).toBeUndefined()
    expect(customRetentionAction(event, [drop, { ...protection, enabled: false }])).toBe('drop')
    protection.definition.protection.checks = []
    expect(customRetentionAction(event, [drop, protection])).toBe('drop')
    protection.definition.protection = { checks: [{}] } as any
    expect(customRetentionAction(event, [drop, protection])).toBe('keep')
})

test('persisted scope preserves lossless compaction while all-scope Store takes priority', () => {
    const event = { event_type: 'application', severity: 'low', http: {}, body: 'canonical body retained' }
    const protection = { source: 'hanasand', enabled: true, definition: structuredClone(eventProtectionDefinition) }
    expect(customRetentionAction(event, [drop, protection])).toBeUndefined()
    const all = { ...protection, definition: { ...protection.definition, protection: { ...protection.definition.protection, appliesTo: 'all' as const } } }
    expect(customRetentionAction(event, [drop, all])).toBe('keep')
})

test('authentication Store scope protects custom Drop without blocking lossless compaction', () => {
    const event = { event_type: 'authentication', severity: 'low' }
    const store = { id: authenticationAuditStoreRule.id, source: 'owned', enabled: true, definition: authenticationAuditStoreRule.definition } as any
    const authDrop = { ...drop, definition: { ...drop.definition, conditions: [{ path: 'event_type', operator: 'equals', value: 'authentication' }] } } as any
    expect(customRetentionAction(event, [store])).toBeUndefined()
    expect(customRetentionAction(event, [authDrop, store])).toBeUndefined()
    expect(customRetentionAction(event, [authDrop, { ...store, enabled: false }])).toBe('drop')
    expect(customRetentionAction(event, [{ ...store, definition: { ...store.definition, storeScope: 'all' } }])).toBe('keep')
})

test('the exact usermod no-op can be dropped while other audit messages remain stored', () => {
    const store = { id: authenticationAuditStoreRule.id, source: 'owned', enabled: true, definition: authenticationAuditStoreRule.definition } as any
    const drop = { source: 'owned', enabled: true, definition: { stage: 'analyze', action: 'drop', conditions: [
        { path: 'message', operator: 'equals', value: 'usermod: no changes', caseSensitive: true },
    ] } } as any
    expect(customRetentionAction({ event_type: 'audit', message: 'usermod: no changes' }, [store, drop])).toBe('drop')
    expect(customRetentionAction({ event_type: 'audit', message: 'usermod: changed account' }, [store, drop])).toBeUndefined()
    expect(customRetentionAction({ event_type: 'audit', message: 'USermod: no changes' }, [store, drop])).toBeUndefined()
})

test('successful local login-monitor events can match an explicit Drop while failed and other auth events stay stored', () => {
    const store = { id: authenticationAuditStoreRule.id, source: 'owned', enabled: true, definition: authenticationAuditStoreRule.definition } as any
    const conditions = [
        { path: 'user.id', operator: 'regex', value: '^login_monitor' },
        { path: 'source.ip', operator: 'equals', value: '127.0.0.1' },
        { path: 'metadata.user_agent', operator: 'regex', value: '^Bun/' },
        { path: 'outcome', operator: 'equals', value: 'success' },
    ]
    const drop = { source: 'owned', enabled: true, definition: { stage: 'analyze', action: 'drop', conditions } } as any
    const event = { event_type: 'authentication', action: 'login', outcome: 'success',
        user: { id: 'login_monitor_20260703021420' }, source: { ip: '127.0.0.1' }, metadata: { user_agent: 'Bun/1.2.3' } }
    expect(customRetentionAction(event, [store, drop])).toBe('drop')
    expect(customRetentionAction({ ...event, outcome: 'failure' }, [store, drop])).not.toBe('drop')
    expect(customRetentionAction({ ...event, source: { ip: '203.0.113.10' } }, [store, drop])).not.toBe('drop')
    expect(customRetentionAction(event, [store])).toBeUndefined()
})
