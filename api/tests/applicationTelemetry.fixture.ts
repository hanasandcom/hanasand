// Pass a local socket directory for an isolated PostgreSQL test cluster.
import { mock } from 'bun:test'
import assert from 'node:assert/strict'
import pg from 'pg'
const host = process.argv[2]
assert(host?.startsWith('/private/tmp/telemetry.'))
const client = new pg.Client({ host, port: 54996, database: 'postgres' })
await client.connect()
const query = client.query.bind(client)
await query('BEGIN')
try {
    await query('CREATE SCHEMA telemetry_test; SET LOCAL search_path TO telemetry_test')
    await query(`CREATE TABLE vms(name text, created_at timestamptz, owner text, created_by text, organization_id text,
        deleted_at timestamptz, delete_after timestamptz, primary_host text, access_users jsonb);
        CREATE TABLE ai_deployments(id text, vm_name text, service_name text, owner_id text, started_by text,
        status text, access_policy text, created_at timestamptz, healthcheck_url text);
        INSERT INTO vms VALUES ('vm',now()-interval '1 day','user','user',null,null,null,'local','[]');
        INSERT INTO ai_deployments VALUES ('a','vm','app','user','user','running','owner_only',now()-interval '1 hour',
            'http://127.0.0.1:8000/health')`)
    mock.module('#constants', () => ({ default: { vm_host_id: 'local' } }))
    mock.module('#db', () => ({
        default: query, queryOnce: query, withDatabaseRetryBudget: async (_ms: number, work: () => Promise<unknown>) => work(),
        tryWithDatabaseAdvisoryLock: async (_key: string, work: () => Promise<unknown>) => ({ acquired: true, result: await work() }),
    }))
    let checks = 0
    mock.module('#utils/recovery/sampleApplication.ts', () => ({
        readTelemetry: async () => {
            checks++
            return { cpu: 12, memory: 34, incoming: 5, outgoing: 6, latency: 9, status: 200 }
        },
    }))
    const { ensureTelemetrySchema, configure, history } = await import('../src/utils/telemetry/store.ts')
    const { collectNext, pruneTelemetry } = await import('../src/utils/telemetry/worker.ts')
    await ensureTelemetrySchema()
    await ensureTelemetrySchema()
    assert.equal(await collectNext(), false)
    assert.equal(await history('a', 'other'), null)
    assert.equal(await configure('a', 'other', 'enable', ''), false)
    process.env.DISABLE_APPLICATION_TELEMETRY = '1'
    assert.equal(await configure('a', 'user', 'enable', ''), false)
    delete process.env.DISABLE_APPLICATION_TELEMETRY
    assert.equal(await configure('a', 'user', 'enable', ''), true)
    assert.equal(await collectNext(), true)
    assert.equal(await collectNext(), false)
    const first = await history('a', 'user')
    assert.equal(first?.rows[0].status, 200)
    assert.equal(await configure('a', 'user', 'disable', 'stale'), false)
    await query(`INSERT INTO ai_deployments SELECT 'b',vm_name,service_name,owner_id,started_by,status,access_policy,
        now(),healthcheck_url FROM ai_deployments;
        UPDATE application_samples SET at=now()-interval '5 minutes';
        UPDATE application_telemetry SET due=now()`)
    assert.equal(await history('a', 'user'), null)
    await collectNext()
    assert.deepEqual((await history('b', 'user'))?.rows.map(r => r.deployment), ['a','b'])
    await query('UPDATE vms SET access_users=\'[1]\'; UPDATE application_telemetry SET due=now()')
    await collectNext()
    assert.equal(checks, 2)
    await query('UPDATE application_samples SET at=at-interval \'8 days\'')
    await pruneTelemetry()
    assert.equal((await query('SELECT * FROM application_samples')).rowCount, 0)
    assert.equal(await configure('b', 'user', 'disable', first!.revision), true)
    const second = await history('b', 'user')
    assert.equal(second?.enabled, false)
    await query('UPDATE vms SET created_at=now()-interval \'1 minute\'')
    assert.equal((await history('b', 'user'))?.revision, '')
    await query('UPDATE vms SET created_at=now()-interval \'1 day\'')
    assert.equal(await configure('b', 'user', 'erase', second!.revision), true)
    assert.equal((await query('SELECT * FROM application_telemetry')).rowCount, 0)
} finally {
    await query('ROLLBACK')
    await client.end()
}
