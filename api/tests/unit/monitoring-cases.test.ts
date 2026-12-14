import { beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'
import type { FastifyReply, FastifyRequest } from 'fastify'

let authorized = true
let admin = false
let rows: Record<string, unknown>[] = []
let values: unknown[] = []
let sql = ''
let mergeInput: Record<string, unknown> | null = null
mock.module('../../src/utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: authorized, id: authorized ? 'owner' : null }) }))
mock.module('../../src/utils/auth/organizationPageAccess.ts', () => ({ default: async () => ({ valid: admin }), hasHanasandInternalPageAccess: async () => admin, HANASAND_ORGANIZATION_ID: 'test-tuning-org' }))
mock.module('../../src/utils/db.ts', () => ({
    default: async (query: string, params: unknown[]) => { sql = query; values = params; return { rows } },
    isDatabaseLowLoad: async () => true,
    tryWithDatabaseAdvisoryLock: async (_key: string, work: () => Promise<unknown>) => work(),
    withTransaction: async <T>(work: (query: () => Promise<unknown>) => Promise<T>) => work(async () => ({ rows })),
}))
mock.module('../../src/utils/monitoringIssues.ts', () => ({ loadMonitoringIssues: async () => [{ caseNumber: 'HA-3', notifications: [{ messageId: 'receipt' }] }] }))
mock.module('../../src/utils/mergeMonitoringCases.ts', () => ({ mergeMonitoringCaseSet: async (input: Record<string, unknown>) => { mergeInput = input; return { targetId: 'HA-3', mergedIds: ['HA-4'] } } }))
mock.module('../../src/utils/monitoringCaseEvents.ts', () => ({ loadMonitoringRelatedChecks: async () => [], monitoringCheckDetails: () => ({ endpoint: 'https://example.com' }), loadMonitoringCaseEvents: async () => ({ events: [{ id: 'run-1' }], eventTotal: 1, eventPage: 0 }) }))
const { getMonitoringCases, mergeMonitoringCasesHandler, updateMonitoringCase } = await import('../../src/handlers/monitoringCases.ts')
const { getLogTuning } = await import('../../src/handlers/logs/tuning.ts')
const app = Fastify()
app.get('/cases/monitoring', getMonitoringCases)
app.get('/cases/monitoring/:id', getMonitoringCases)
app.patch('/cases/monitoring/:id', updateMonitoringCase)
app.post('/cases/monitoring/merge', mergeMonitoringCasesHandler)
beforeEach(() => { authorized = true; admin = false; rows = []; values = []; sql = ''; mergeInput = null })

async function readTuningSnapshot() {
    let body: unknown
    const reply = {
        header: () => reply,
        status: () => reply,
        send: (value: unknown) => { body = value; return reply },
    }
    await getLogTuning({} as FastifyRequest, reply as unknown as FastifyReply)
    return body
}

test('authentication is required before querying cases', async () => {
    authorized = false
    expect((await app.inject('/cases/monitoring')).statusCode).toBe(401)
    expect(sql).toBe('')
})
test('list preserves owner and organization boundaries; elevated access is checked server-side', async () => {
    await app.inject('/cases/monitoring?organizationId=org-1&tenantId=org-1')
    expect(values).toEqual([false, 'owner', 'org-1', null])
    expect(sql).toContain('a.owner_id = $2')
    expect(sql).toContain('a.organization_id IS NOT DISTINCT FROM $3::text')
    admin = true
    await app.inject('/cases/monitoring')
    expect(values).toEqual([true, 'owner', null, null])
    expect((await app.inject('/cases/monitoring?tenantId=someone-else')).statusCode).toBe(403)
})
test('summary list preserves list fields and scope without loading detail bodies', async () => {
    rows = [{ id: '3', monitor_name: 'Monitor', kind: 'failure', summary: 'HTTP 503',
        first_seen_at: '2026-09-01T00:00:00Z', last_seen_at: '2026-09-02T00:00:00Z',
        updated_at: '2026-09-03T00:00:00Z',
        resolution: { type: 'ai', actor: 'owner', confirmedAt: '2026-09-03T00:00:00Z' } }]
    const result = await app.inject('/cases/monitoring?view=summary&organizationId=org-1&tenantId=org-1')
    expect(result.statusCode).toBe(200)
    expect(values).toEqual([false, 'owner', 'org-1', null])
    expect(sql).toContain('GREATEST(i.last_seen_at')
    expect(sql).not.toContain('SELECT i.*')
    expect(sql).toContain('a.owner_id = $2')
    expect(result.json().items[0]).toMatchObject({ id: 'HA-3', updatedAt: '2026-09-03T00:00:00Z', resolution: rows[0].resolution })
    for (const field of ['history', 'comments', 'diskDiagnostics']) expect(result.json().items[0]).not.toHaveProperty(field)
    expect((await app.inject('/cases/monitoring?view=summary&tenantId=other')).statusCode).toBe(403)
    authorized = false
    expect((await app.inject('/cases/monitoring?view=summary')).statusCode).toBe(401)
})
test('open-case count filters resolved and closed monitoring issues in SQL', async () => {
    rows = [{ total: 3 }]
    const startedAt = performance.now()
    const result = await app.inject('/cases/monitoring?view=open-count&organizationId=org-1&tenantId=org-1')
    const elapsedMs = performance.now() - startedAt
    expect(result.statusCode).toBe(200)
    expect(elapsedMs).toBeLessThan(20)
    expect(result.json()).toEqual({ total: 3 })
    expect(values).toEqual([false, 'owner', 'org-1'])
    expect(sql).toContain('COALESCE(i.status_override, CASE WHEN i.resolved_at IS NULL THEN \'open\' ELSE \'resolved\' END) IN (\'open\', \'in_progress\', \'escalated\')')
    expect(sql).not.toContain('SELECT i.*')
})
test('cached tuning snapshot reads stay under 20ms and skip the all-time query', async () => {
    admin = true
    const generatedAt = new Date().toISOString()
    const logs = [{ message: 'failed exec: /usr/sbin/host', event_count: '42', storage_bytes: '8192' }]
    rows = [{ generated_at: generatedAt, logs, refreshing: false }]
    const first = await readTuningSnapshot()
    expect(first).toMatchObject({ organizationId: 'test-tuning-org', generatedAt, logs, pending: false })
    const queryAfterFirstRead = sql
    const startedAt = performance.now()
    const second = await readTuningSnapshot()
    const elapsedMs = performance.now() - startedAt
    expect(second).toMatchObject({ generatedAt, logs })
    expect(sql).toBe(queryAfterFirstRead)
    expect(elapsedMs).toBeLessThan(20)
})
test('default lists and details retain full history even if summary is requested on a detail', async () => {
    rows = [{ id: '3', monitor_name: 'Monitor', automation_id: 'monitor', kind: 'failure', summary: 'HTTP 503', history: [{ id: 'event', at: '2026-09-03T00:00:00Z', note: 'Evidence' }], comments: [{ id: 'comment', body: 'Keep me' }], disk_diagnostics: { host: 'server' } }]
    expect((await app.inject('/cases/monitoring')).json().items[0]).toMatchObject({ comments: rows[0].comments, diskDiagnostics: { host: 'server' } })
    expect(sql).toContain('SELECT i.*')
    expect((await app.inject('/cases/monitoring/HA-3?view=summary')).json().case.history).toContainEqual(rows[0].history[0])
    expect(sql).toContain('SELECT i.*')
})
test('existing MON references expose persisted lifecycle and notification details', async () => {
    rows = [{ id: '3', monitor_name: 'Inference', summary: 'HTTP 503', kind: 'failure', occurrences: 53, automation_id: 'monitor', resolved_at: null }]
    let result = await app.inject('/cases/monitoring/HA-3')
    expect(result.json().case).toMatchObject({ id: 'HA-3', title: 'HA-3 · Inference', status: 'open', occurrences: 53, notifications: [{ messageId: 'receipt' }] })
    expect(values).toEqual([false, 'owner', null, '3'])
    const legacy = await app.inject('/cases/monitoring/MON-3')
    expect(legacy.json().case).toEqual(result.json().case)
    rows[0].resolved_at = '2026-09-07T10:00:00Z'
    result = await app.inject('/cases/monitoring/HA-3')
    expect(result.json().case.status).toBe('resolved')
    rows = []
    expect((await app.inject('/cases/monitoring/HA-3')).statusCode).toBe(404)
    expect((await app.inject('/cases/monitoring/HA-invalid')).statusCode).toBe(404)
})

const patch = (payload: unknown, suffix = '') => app.inject({ method: 'PATCH', url: `/cases/monitoring/HA-3${suffix}`, payload })
test('case mutations require authentication, valid input and the same owner scope as reads', async () => {
    authorized = false
    expect((await patch({ status: 'closed' })).statusCode).toBe(401)
    expect(sql).toBe('')
    authorized = true
    for (const payload of [{}, { status: 'invalid' }, { severity: 'urgent' }, { notificationsEnabled: 'yes' }, { comment: ' ' }, { comment: 'a'.repeat(5001) }, { author: 'someone' }]) {
        expect((await patch(payload)).statusCode).toBe(400)
    }
    expect(sql).toBe('')
    expect((await patch({ status: 'closed' }, '?tenantId=other')).statusCode).toBe(403)
    expect((await patch({ status: 'closed', comment: 'Verified recovered' })).statusCode).toBe(404)
    expect(sql).toContain('a.owner_id = $2')
    expect(sql).toContain('a.organization_id IS NOT DISTINCT FROM $3::text')
})

test('case merge validates selected HA cases and delegates the scoped merge', async () => {
    authorized = false
    expect((await app.inject({ method: 'POST', url: '/cases/monitoring/merge', payload: { targetId: 'HA-3', sourceIds: ['HA-4'] } })).statusCode).toBe(401)
    authorized = true
    for (const payload of [
        {},
        { targetId: 'HA-3', sourceIds: [] },
        { targetId: 'HA-3', sourceIds: ['HA-3'] },
        { targetId: 'HA-invalid', sourceIds: ['HA-4'] },
        { targetId: 'HA-3', sourceIds: ['HA-4', 'HA-4'] },
        { targetId: 'HA-3', sourceIds: ['MON-4'] },
    ]) {
        expect((await app.inject({ method: 'POST', url: '/cases/monitoring/merge', payload })).statusCode).toBe(400)
    }
    expect((await app.inject({ method: 'POST', url: '/cases/monitoring/merge?tenantId=other', payload: { targetId: 'HA-3', sourceIds: ['HA-4'] } })).statusCode).toBe(403)
    const result = await app.inject({ method: 'POST', url: '/cases/monitoring/merge?organizationId=org-1', payload: { targetId: 'HA-3', sourceIds: ['HA-4'] } })
    expect(result.statusCode).toBe(200)
    expect(result.json()).toEqual({ ok: true, targetId: 'HA-3', mergedIds: ['HA-4'] })
    expect(mergeInput).toMatchObject({ targetId: '3', sourceIds: ['4'], viewerId: 'owner', organizationId: 'org-1', actor: 'owner', actorType: 'human' })
})
test('updates preserve recovery timestamps and append comments with authenticated attribution', async () => {
    rows = [{ id: '3' }]
    expect((await patch({ status: 'closed', severity: 'critical', notificationsEnabled: false, comment: ' Investigating ' }, '?organizationId=org-1')).statusCode).toBe(200)
    expect(values.slice(0, 7)).toEqual([false, 'owner', 'org-1', '3', 'closed', 'critical', false])
    expect(JSON.parse(values[7] as string)[0]).toMatchObject({ author: 'owner', body: 'Investigating' })
    expect(sql).toContain('comments = i.comments || $8::jsonb')
    expect(sql).not.toContain('resolved_at =')
    expect((await patch({ status: 'open' })).statusCode).toBe(200)
    expect(values[4]).toBe('open')
    expect(values[7]).toBe('[]')
})

test('resolution requires a comment and records its method and authenticated resolver', async () => {
    for (const status of ['closed', 'resolved']) {
        expect((await patch({ status })).statusCode).toBe(400)
        expect((await patch({ status, comment: '   ' })).statusCode).toBe(400)
    }
    rows = [{ id: '3' }]
    expect((await patch({ status: 'resolved', resolutionMethod: 'ai', comment: 'AI fixed the query; health checks passed.' })).statusCode).toBe(200)
    expect(JSON.parse(values[9] as string)).toMatchObject({ type: 'ai', actor: 'owner', note: 'AI fixed the query; health checks passed.' })
    expect(JSON.parse(values[8] as string)).toMatchObject({ actor: 'owner', actorType: 'human' })
    expect((await patch({ status: 'in_progress' })).statusCode).toBe(200)
    expect(sql).toContain('WHEN $5::text IN (\'open\', \'in_progress\') THEN NULL')
    expect(sql).toContain('\'fromStatus\'')
    expect((await patch({ resolutionMethod: 'human' })).statusCode).toBe(400)
})
test('confirmation is conditional on the exact unresolved review and cannot be combined with a resolution', async () => {
    expect((await patch({ confirmResolutionId: 'r1', status: 'closed', comment: 'Review' })).statusCode).toBe(400)
    expect((await patch({ confirmResolutionId: 'r1' })).statusCode).toBe(409)
    rows = [{ id: '3' }]
    expect((await patch({ confirmResolutionId: 'r1' })).statusCode).toBe(200)
    expect(values[10]).toBe('r1')
    expect(sql).toContain('i.resolution->>\'id\' = $11')
    expect(sql).toContain('i.resolution->>\'confirmedAt\' IS NULL')
    expect(sql).toContain('IN (\'resolved\', \'closed\')')
})

test('legacy recovery is attributed to monitoring and unknown manual resolvers are never invented', async () => {
    rows = [{ id: '3', monitor_name: 'Monitor', kind: 'failure', summary: 'HTTP 503', first_seen_at: '2026-09-01T00:00:00Z', resolved_at: '2026-09-02T00:00:00Z', automation_id: 'monitor', comments: [] }]
    let item = (await app.inject('/cases/monitoring/HA-3')).json().case
    expect(item.resolution.type).toBe('automation')
    expect(item.history.at(-1)).toMatchObject({ actor: 'Health monitoring', action: 'recovered' })
    rows[0].status_override = 'closed'
    rows[0].comments = [{ id: 'old-comment', author: 'Codex (AI)', body: 'Verified recovery', createdAt: '2026-09-03T00:00:00Z' }]
    item = (await app.inject('/cases/monitoring/HA-3')).json().case
    expect(item.resolution.type).toBe('unknown')
    expect(item.history.at(-1)).toMatchObject({ actor: 'Codex (AI)', note: 'Verified recovery' })
})

test('shared cases identify additional affected checks', async () => {
    rows = [{ id: '3', monitor_name: 'OVH RAM', kind: 'failure', summary: 'HTTP 503', check_count: 5, resolved_at: '2026-09-14T20:04:00Z' }]
    const result = await app.inject('/cases/monitoring/HA-3')
    expect(result.json().case.title).toBe('HA-3 · OVH RAM (+4 checks)')
    expect(result.json().case.relatedChecks).toEqual([])
})

test('legacy missing host metric cases are presented as medium-severity monitoring warnings', async () => {
    rows = [{ id: '4', monitor_name: 'Inspur CPU', target_url: 'system:metrics', kind: 'failure', summary: 'JSON field unavailable: host.cpuPercent.', resolved_at: null }]
    const result = await app.inject('/cases/monitoring/HA-4')
    expect(result.json().case).toMatchObject({
        summary: 'Host metrics unavailable for Inspur CPU: the CPU reading (host.cpuPercent) is missing or invalid in the latest snapshot. Host status is unknown. Check the metrics collector and its latest snapshot.',
        severity: 'medium',
    })
})
