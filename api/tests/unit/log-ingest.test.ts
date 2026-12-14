import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'
let stored: unknown[] = [], fail = false, failCommit = false
let hold: Promise<void> | undefined
const operations: string[] = []
const transactionQuery = async () => ({ rows: [] })
const runQuery = async () => ({ rows: [] })
mock.module('#db', () => ({ default: runQuery, isTransientDatabaseError: () => false, withTransaction: async (work: (query: typeof transactionQuery) => Promise<void>) => {
    operations.push('begin')
    const start = stored.length
    try {
        await hold
        await work(transactionQuery)
        if (failCommit) throw new Error('Commit failed')
        operations.push('commit')
    } catch (error) { stored.length = start; operations.push('rollback'); throw error }
} }))
const previousToken = process.env.LOG_INGEST_TOKEN
const previousRemoteOnly = process.env.LOGS_OUTBOX_REMOTE_ONLY
const previousDirect = process.env.LOGS_SERVICE_DIRECT
const previousLogsUrl = process.env.LOGS_SERVICE_URL
mock.module('#utils/auth/internalToken.ts', () => ({ default: (req: any) => req.headers.authorization === 'Bearer existing-internal-token' }))
mock.module('#utils/logs/recordLog.ts', () => ({ recordLogBatch: async (events: unknown[], query: unknown) => {
    expect(query).toBe(process.env.LOGS_SERVICE_DIRECT === '1' ? runQuery : transactionQuery)
    if (fail) throw new Error('Database unavailable')
    stored.push(...events)
} }))
const { default: ingestLog, hasLogIngestToken, logIngestCapacity } = await import('../../src/handlers/logs/ingest.ts')
const app = Fastify()
app.post('/logs/ingest', ingestLog)
beforeEach(() => { stored = []; fail = false; failCommit = false; operations.length = 0; process.env.LOG_INGEST_TOKEN = 'dedicated-log-token'; delete process.env.LOGS_OUTBOX_REMOTE_ONLY; delete process.env.LOGS_SERVICE_DIRECT })
afterAll(async () => {
    await app.close()
    if (previousToken === undefined) delete process.env.LOG_INGEST_TOKEN; else process.env.LOG_INGEST_TOKEN = previousToken
    if (previousRemoteOnly === undefined) delete process.env.LOGS_OUTBOX_REMOTE_ONLY; else process.env.LOGS_OUTBOX_REMOTE_ONLY = previousRemoteOnly
    if (previousDirect === undefined) delete process.env.LOGS_SERVICE_DIRECT; else process.env.LOGS_SERVICE_DIRECT = previousDirect
    if (previousLogsUrl === undefined) delete process.env.LOGS_SERVICE_URL; else process.env.LOGS_SERVICE_URL = previousLogsUrl
})
const payload = { service: 'audit', host: 'inspur', message: 'whoami', metadata: { process: { executable: '/usr/bin/whoami' } } }
const send = (authorization: string, body: unknown = payload) => app.inject({ method: 'POST', url: '/logs/ingest', headers: { authorization }, payload: body as any })
test('scoped ingestion token and existing internal clients are accepted', async () => {
    expect((await send('Bearer dedicated-log-token')).statusCode).toBe(201)
    expect((await send('Bearer existing-internal-token')).statusCode).toBe(201)
    expect(stored).toHaveLength(2)
    expect(hasLogIngestToken({ headers: { authorization: 'Bearer dedicated%2Dlog%2Dtoken' } })).toBe(true)
    for (const token of ['', 'dedicated-log-token', 'Bearer wrong', 'Bearer dedicated-log-tokem']) expect((await send(token)).statusCode).toBe(401)
    delete process.env.LOG_INGEST_TOKEN
    expect((await send('Bearer dedicated-log-token')).statusCode).toBe(401)
})
test('remote-only mode durably accepts legacy senders into the Logs transfer outbox', async () => {
    process.env.LOGS_OUTBOX_REMOTE_ONLY = '1'
    process.env.LOGS_SERVICE_URL = 'https://logs.hanasand.com'
    const response = await send('Bearer dedicated-log-token')
    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({ ok: true, accepted: 1 })
    expect(stored).toHaveLength(1)
    expect(operations).toEqual(['begin', 'commit'])
})
test('direct mode submits after validation without opening a Hanasand transaction', async () => {
    process.env.LOGS_OUTBOX_REMOTE_ONLY = '1'
    process.env.LOGS_SERVICE_DIRECT = '1'
    process.env.LOGS_SERVICE_URL = 'https://logs.hanasand.com'
    const response = await send('Bearer dedicated-log-token')
    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({ ok: true, accepted: 1 })
    expect(stored).toHaveLength(1)
    expect(operations).toEqual([])
})
test('validates the full batch before storage and only acknowledges durable writes', async () => {
    expect((await send('Bearer dedicated-log-token', { events: [payload, { ...payload, metadata: 'bad' }] })).statusCode).toBe(400)
    expect(stored).toHaveLength(0)
    expect(operations).toEqual([])
    fail = true
    expect((await send('Bearer dedicated-log-token')).statusCode).toBe(500)
    expect(stored).toHaveLength(0)
})

test('replaces PostgreSQL-incompatible NUL characters in log text and nested metadata', async () => {
    const event = { ...payload, service: 'audit\u0000d', message: 'who\u0000ami', metadata: { note: 'first\u0000second', nested: [{ value: '\u0000' }] } }
    const response = await send('Bearer dedicated-log-token', event)
    expect(response.statusCode).toBe(201)
    expect(stored[0]).toEqual({ ...event, service: 'audit\uFFFDd', message: 'who\uFFFDami', metadata: { note: 'first\uFFFDsecond', nested: [{ value: '\uFFFD' }] }, level: 'info' })
    expect(JSON.stringify(stored[0])).not.toContain('\u0000')
})


test('a full collector batch uses one durable transaction', async () => {
    const response = await send('Bearer dedicated-log-token', { events: Array.from({ length: 200 }, (_, index) => ({ ...payload, sourceEventId: `fixture-${index}` })) })
    expect(response.statusCode).toBe(201)
    expect(response.json()).toEqual({ ok: true, accepted: 200 })
    expect(stored).toHaveLength(200)
    expect(operations).toEqual(['begin', 'commit'])
})

test('rejects a batch over the limit before starting a transaction', async () => {
    const events = Array.from({ length: 201 }, () => payload)
    const response = await send('Bearer dedicated-log-token', { events })
    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'Send 1–200 events.' })
    expect(operations).toEqual([])
    expect(stored).toHaveLength(0)
})

test('commit failure rolls back the batch and never acknowledges it', async () => {
    failCommit = true
    expect((await send('Bearer dedicated-log-token', { events: [payload, payload] })).statusCode).toBe(500)
    expect(stored).toHaveLength(0)
    expect(operations).toEqual(['begin', 'rollback'])
})

test('busy ingestion leaves pool capacity available and retries only unacknowledged batches', async () => {
    let release!: () => void
    hold = new Promise<void>(resolve => { release = resolve })
    const active = Array.from({ length: logIngestCapacity }, () => Promise.resolve(send('Bearer dedicated-log-token')))
    try {
        for (let attempt = 0; operations.length < logIngestCapacity && attempt < 100; attempt++) await Bun.sleep(1)
        expect(operations).toHaveLength(logIngestCapacity)
        const busy = await send('Bearer dedicated-log-token')
        expect(busy.statusCode).toBe(503)
        expect(busy.headers['retry-after']).toBe('1')
        expect(busy.json().code).toBe('LOG_INGEST_BUSY')
        expect(operations).toHaveLength(logIngestCapacity)
        expect(stored).toHaveLength(0)
        expect((await send('Bearer wrong')).statusCode).toBe(401)
        release(); hold = undefined
        expect((await Promise.all(active)).every(response => response.statusCode === 201)).toBe(true)
        expect((await send('Bearer dedicated-log-token')).statusCode).toBe(201)
        expect(stored).toHaveLength(logIngestCapacity + 1)
        failCommit = true
        for (let i = 0; i <= logIngestCapacity; i++) expect((await send('Bearer dedicated-log-token')).statusCode).toBe(500)
        failCommit = false
        expect((await send('Bearer dedicated-log-token')).statusCode).toBe(201)
    } finally { release(); hold = undefined; await Promise.allSettled(active) }
})


test('unexpected outer event fields reject the entire batch before analysis or acknowledgment', async () => {
    for (const field of ['error', 'detections', 'unexpected']) {
        const event = { ...payload, [field]: 'suspicious content' }
        for (const body of [event, { events: [payload, event] }]) {
            const response = await send('Bearer dedicated-log-token', body)
            expect(response.statusCode).toBe(400)
            expect(response.json()).toEqual({ error: 'Invalid log event.' })
            expect(stored).toEqual([])
            expect(operations).toEqual([])
        }
    }
    expect((await send('Bearer dedicated-log-token', { ...payload, level: 'info', sourceEventId: 'known', timestamp: '2026-09-24T00:00:00Z' })).statusCode).toBe(201)
    expect(stored).toHaveLength(1)
})
