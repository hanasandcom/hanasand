import { expect, mock, test } from 'bun:test'
import { eventProtectionDefinition } from '../../src/utils/events/eventProtection.ts'
import { exactCaseSensitiveMessage, finiteRegexAlternatives, hasIndexedProcessExecutableSelector, hasPostgresRegexCandidate, messageCandidatePredicate, processExecutableCandidatePredicate } from '../../src/utils/events/previewPredicate.ts'
mock.module('#db', () => ({ default: async () => ({ rows: [] }) }))
const { matchRulePage, scanRulePreview: scan, validPreviewWindow } = await import('../../src/utils/events/rulePreview.ts')
const { matchesRule } = await import('../../src/utils/events/conditions.ts')
test('historical message candidate filtering leaves unsupported expressions for the full matcher', () => {
    let index = 6
    const bind = () => `$${++index}`
    expect(messageCandidatePredicate([{ path: 'message', operator: 'regex', value: '^(runc .*|journalctl .*)$' }], 'message', bind)).toContain('~* $7')
    expect(messageCandidatePredicate([{ path: 'message', operator: 'regex', value: '^(journalctl --no-pager.*|runc .*|wget -qO- http://localhost:3000.*)$' }], 'message', bind)).toContain('~* $8')
    expect(messageCandidatePredicate([{ path: 'message', operator: 'regex', value: '(?=runc)runc' }], 'message', bind)).toBe('TRUE')
})
test('finite anchored regexes produce safe index candidates', () => {
    expect(finiteRegexAlternatives('^(?:http-traffic|cdn|hanasand[-_]api|api|hanasand-api-[1-4])$'))
        .toEqual(['http-traffic', 'cdn', 'hanasand-api', 'hanasand_api', 'api', 'hanasand-api-1', 'hanasand-api-2', 'hanasand-api-3', 'hanasand-api-4'])
    expect(finiteRegexAlternatives('^service-[1-3]$')).toEqual(['service-1', 'service-2', 'service-3'])
    expect(finiteRegexAlternatives('^service-.*$')).toBeNull()
})
test('process executable regex candidates are limited to anchored literal paths', () => {
    const executable = { path: 'process.executable', operator: 'regex' as const, value: '^(?:/usr/bin/curl|/usr/bin/wget)$' }
    const unsupported = { ...executable, value: '(?=curl)curl' }
    const params: string[] = []
    const predicate = processExecutableCandidatePredicate([executable], value => {
        params.push(value)
        return `$${params.length}`
    })

    expect(hasIndexedProcessExecutableSelector([executable])).toBe(true)
    expect(hasIndexedProcessExecutableSelector([unsupported])).toBe(false)
    expect(predicate).toContain('normalized#>>')
    expect(predicate).toContain('LIKE $1 ESCAPE')
    expect(params).toEqual(['lruc/nib/rsu/%', 'tegw/nib/rsu/%'])
    expect(processExecutableCandidatePredicate([unsupported], () => '$1')).toBeNull()
})
test('the preview fast path uses the same dotted object paths as the rule matcher', async () => {
    const conditions = [{ path: 'source.product', operator: 'regex' as const, value: '^api$' }]
    const events = [{ source: { product: 'api' } }, { source: { product: 'web' } }, { source: [{ product: 'api' }] }]
    expect(await matchRulePage(events, conditions)).toEqual(events.flatMap((event, index) => matchesRule(event, conditions) ? [index] : []))
    expect(await matchRulePage(events, conditions)).toEqual([0])
})
test('exact-message index selector is limited to short case-sensitive equalities', () => {
    const exact = { path: 'message', operator: 'equals' as const, value: 'failed exec: /usr/sbin/xsel', caseSensitive: true }
    expect(exactCaseSensitiveMessage([exact])).toEqual(exact)
    expect(exactCaseSensitiveMessage([{ ...exact, caseSensitive: false }])).toBeUndefined()
    expect(exactCaseSensitiveMessage([{ ...exact, value: '€'.repeat(683) }])).toBeUndefined()
})
test('event message candidates use the existing log trigram index for literal prefixes', () => {
    const values: string[] = []
    const predicate = messageCandidatePredicate([{ path: 'message', operator: 'regex', value: '^runc .*$' }], 'normalized->>\'message\'', value => {
        values.push(value)
        return `$${values.length}`
    })
    expect(predicate).toContain('translate(lower(normalized::text), \' \', \'0\') LIKE $1')
    expect(values[0]).toBe('%runc0%')
})
test('replay can keep the authoritative message regex without forcing a broad trigram bitmap', () => {
    const condition = { path: 'message', operator: 'regex' as const, value: '^sleep\\s+(?:[0-9]|[1-5][0-9])(?:\\.\\d+)?$', caseSensitive: true }
    const values: string[] = []
    const predicate = messageCandidatePredicate([condition], 'normalized->>\'message\'', value => {
        values.push(value)
        return `$${values.length}`
    }, { useTrigram: false })
    expect(predicate).toContain('normalized->>\'message\' COLLATE "C" ~ $1')
    expect(predicate).not.toContain('translate(lower(normalized::text)')
    expect(values).toEqual(['^sleep[[:space:]]+([0-9]|[1-5][0-9])(\\.[0-9]+)?'])
    expect(hasPostgresRegexCandidate(condition)).toBe(true)
    expect(hasPostgresRegexCandidate({ ...condition, value: '(?=sleep)sleep' })).toBe(false)
})
test('unsupported scalar regexes do not leave unused SQL bind parameters', async () => {
    let statement = ''
    let values: unknown[] = []
    await scanRulePreview('org-a', true, {
        from: null, until: '2026-09-02T00:00:00Z', action: 'keep',
        conditions: [{ path: 'service', operator: 'regex', value: '(?=api)api' }],
    }, (async (sql: string, params: unknown[]) => {
        statement = sql
        values = params
        return { rows: [] }
    }) as any, { storedLogsOnly: true })
    const placeholders = [...statement.matchAll(/\$(\d+)/g)].map(match => Number(match[1]))
    expect([...new Set(placeholders)].sort((left, right) => left - right)).toEqual(Array.from({ length: values.length }, (_, index) => index + 1))
})
const scanRulePreview: typeof scan = (org, canReadLogs, input, query) => scan(org, canReadLogs, input,
    (async (sql: string, params: any) => sql.includes('FROM rules')
        ? { rows: [{ enabled: true, definition: eventProtectionDefinition }] } : query!(sql, params)) as any)
const input = { from: '2026-09-01T00:00:00Z', until: '2026-09-02T00:00:00Z', action: 'drop' as const, conditions: [{ path: 'http.status_code', operator: 'equals' as const, value: '200' }] }
const row = (id: number, severity = 'low', status = 200) => ({ id: String(id), timestamp: '2026-09-01 12:00:00.123456+00', normalized: { severity, http: { status_code: status }, service: `service-${id % 7}`, message: 'x'.repeat(1000) } })
test('preview uses runtime selectors regardless of event severity for Drop', async () => {
    const query = async (sql: string, params: unknown[]) => {
        expect(sql).toContain('organization_id=$1 AND ingestion_id <> \'logs\'')
        expect(sql).toContain('received_at <= $2::timestamptz')
        expect(sql).not.toContain('normalized->>\'severity\' = \'low\'')
        expect(sql).not.toContain('($4::timestamptz IS NULL OR event_timestamp >= $4::timestamptz)')
        expect(sql).not.toContain('($5::timestamptz IS NULL OR (event_timestamp,id)')
        expect(params.slice(0, 3)).toEqual(['org-a', input.until, input.from])
        expect(params).not.toContain(null)
        expect(sql).not.toContain('jsonb_typeof')
        expect(params).not.toContainEqual(['http', 'status_code'])
        return { rows: [row(1), row(2, 'high'), row(3, 'unknown'), row(4, 'low', 404)] }
    }
    const page = await scanRulePreview('org-a', false, input, query as any)
    expect(page.count).toBe(3)
    expect(page.events.map(event => event.id)).toEqual(['1', '2', '3'])
    expect(page.events[0].normalized.message).toHaveLength(500)
    expect(page.cursor).toBeNull()
})
test('preview applies scalar conditions after bounding database candidates', async () => {
    let sql = ''
    let params: unknown[] = []
    await scanRulePreview('org-a', true, { ...input, action: 'keep', conditions: [{ path: 'event_type', operator: 'equals', value: 'authentication' }] }, (async (query: string, values: unknown[]) => {
        sql = query; params = values; return { rows: [] }
    }) as any)
    expect(sql).not.toContain('lower(event_type COLLATE "C")')
    expect(params).not.toContain('authentication')
})
test('stored log estimates scope processed logs and use the trigram candidate index', async () => {
    let sql = ''
    let params: unknown[] = []
    await scan('org-a', true, { ...input, action: 'keep', conditions: [
        { path: 'service', operator: 'regex', value: '^(?:http-traffic|cdn|hanasand[-_]api|api|hanasand-api-[1-4])$' },
        { path: 'host', operator: 'regex', value: '^(native|inspur|ovhcloud)$' },
    ] }, (async (query: string, values: unknown[]) => {
        sql = query; params = values; return { rows: [] }
    }) as any, { storedLogsOnly: true })
    expect(sql).toContain('ingestion_id=\'logs\' AND processing_status=\'processed\'')
    expect(sql).toContain('translate(lower(normalized::text)')
    expect(params).toContain('ovhcloud')
    expect(params).not.toContain('GET')
})
test('stored previews with an exact message use the newest-first event index path', async () => {
    let sql = ''
    let params: unknown[] = []
    await scan('org-a', true, { ...input, action: 'keep', conditions: [
        { path: 'message', operator: 'equals', value: 'failed exec: /usr/sbin/xsel', caseSensitive: true },
        { path: 'process.executable', operator: 'equals', value: '/usr/sbin/xsel' },
        { path: 'metadata.collector', operator: 'equals', value: 'auditd' },
    ] }, (async (query: string, values: unknown[]) => { sql = query; params = values; return { rows: [] } }) as any, { storedLogsOnly: true })
    expect(sql).toContain('ORDER BY event_timestamp DESC, id DESC LIMIT')
    expect(sql).toContain('normalized->>\'message\' = $')
    expect(sql).toContain('octet_length(normalized->>\'message\') <= 2048')
    expect(sql).toContain('normalized #>>')
    expect(sql).not.toContain('translate(lower(normalized::text)')
    expect(sql).not.toContain('left(reverse(lower(COALESCE(normalized')
    expect(params).toContain('failed exec: /usr/sbin/xsel')
})
test('complete count is independent of bounded random sample; cursors preserve microseconds', async () => {
    const query = async () => ({ rows: Array.from({ length: 2000 }, (_, index) => row(index)) })
    const page = await scanRulePreview('org-a', true, { ...input, sample: true }, query as any)
    expect(page.count).toBe(2000)
    expect(page.events).toHaveLength(100)
    expect(page.events.map(event => event.rank)).toEqual(page.events.map(event => event.rank).sort((a, b) => a - b))
    expect(page.cursor).toEqual({ time: '2026-09-01 12:00:00.123456+00', id: '1999' })
    let params: unknown[] = []
    await scanRulePreview('org-a', true, { ...input, cursor: page.cursor }, (async (_sql: string, p: unknown[]) => { params = p; return { rows: [] } }) as any)
    expect(params.slice(3, 5)).toEqual([page.cursor?.time, '1999'])
})
test('preview preserves JavaScript regex and contains semantics and Store can match high events', async () => {
    const query = async () => ({ rows: [row(1, 'high'), row(2, 'medium', 404)] })
    for (const condition of [{ path: 'service', operator: 'contains' as const, value: 'SERVICE' }, { path: 'http.status_code', operator: 'regex' as const, value: '^(?=200)\\d{3}$' }]) {
        const page = await scanRulePreview('org-a', true, { ...input, action: 'keep', conditions: [condition] }, query as any)
        expect(page.count).toBe(condition.operator === 'contains' ? 2 : 1)
    }
})
test('invalid and forged preview windows are rejected', () => {
    expect(validPreviewWindow(input)).toBe(true)
    for (const change of [{ until: 'invalid' }, { until: '2099-01-01' }, { from: '2026-09-03' }, { cursor: { time: input.until, id: '' } }, { action: 'delete' }]) expect(validPreviewWindow({ ...input, ...change })).toBe(false)
})

test('pathological regex is terminated without blocking the API event loop', async () => {
    let responsive = false
    const timer = setTimeout(() => { responsive = true }, 25)
    await expect(scanRulePreview('org-a', true, { ...input, action: 'keep', conditions: [{ path: 'message', operator: 'regex', value: '^(a+)+$' }] }, (async () => ({ rows: Array.from({ length: 20 }, (_, index) => ({ ...row(index), normalized: { message: 'a'.repeat(100) + '!' } })) })) as any)).rejects.toThrow('takes too long')
    clearTimeout(timer)
    expect(responsive).toBe(true)
})


test('Drop preview excludes explicit suspicious evidence even on Low HTTP 200 events', async () => {
    const base = row(1)
    const suspicious = [
        { detections: [{ rule_id: 'attack' }] }, { signature: 'attack' }, { outcome: 'failure' },
        { metadata: { error: 'permission denied' } },
        { metadata: { structured: { access: { inspection: { bodyEmpty: true, headersSafe: false, pathSafe: true } } } } },
        { metadata: { request: { body: 'payload' } } },
    ].map((patch, index) => ({ ...row(index + 2), normalized: { ...base.normalized, ...patch } }))
    const query = async () => ({ rows: [base, ...suspicious] })
    const drop = await scanRulePreview('org-a', true, input, query as any)
    expect(drop.count).toBe(1)
    expect(drop.events.map(event => event.id)).toEqual(['1'])
    expect((await scanRulePreview('org-a', true, { ...input, action: 'keep' }, query as any)).count).toBe(7)
})
