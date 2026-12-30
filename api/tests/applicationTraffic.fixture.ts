import { mock } from 'bun:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import Fastify from 'fastify'

const host = process.argv[2]
assert(host?.startsWith('/private/tmp/telemetry.'))
const client = new pg.Client({ host, port: 54996, database: 'postgres' })
await client.connect()
const query = client.query.bind(client)
await query('BEGIN')
try {
    await query('CREATE SCHEMA traffic_test; SET LOCAL search_path TO traffic_test')
    await query(`CREATE TABLE vms(name text, created_at timestamptz, owner text, created_by text, organization_id text,
        deleted_at timestamptz, delete_after timestamptz, primary_host text);
        CREATE TABLE vm_details(name text,device_eth0_ipv4_address text);
        CREATE TABLE vm_public_ports(id bigint PRIMARY KEY,vm_name text,name text,guest_port int,
            route_type text,created_by text,created_at timestamptz);
        CREATE TABLE application_stack_routes(route_id bigint PRIMARY KEY,owner_id text,vm text,service text);
        CREATE TABLE application_domains(route_id bigint, hostname text, created_at timestamptz,valid_until timestamptz);
        CREATE TABLE ai_deployments(id text, vm_name text, service_name text, owner_id text, started_by text,
        status text, created_at timestamptz, healthcheck_url text);
        INSERT INTO vms VALUES ('vm',now()-interval '1 day','user','user',null,null,null,'local');
        INSERT INTO vm_details VALUES ('vm','10.1.1.9');
        INSERT INTO vm_public_ports VALUES (1,'vm','shop',8000,'http','user',now()-interval '1 hour');
        INSERT INTO application_domains VALUES (1,'shop.example.org',now()-interval '10 minutes',now()+interval '1 day');
        INSERT INTO ai_deployments VALUES ('a','vm','app','user','user','running',now()-interval '30 minutes',
            'http://127.0.0.1:8000/health')`)
    mock.module('#constants', () => ({ default: { vm_host_id: 'local', vm_port_route_token: 'fixture' } }))
    mock.module('#db', () => ({ default: query, queryOnce: query }))
    mock.module('#utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: true, id: 'user' }) }))
    const { ensureApplicationTrafficSchema, pruneTraffic } = await import('../src/utils/applicationTraffic/store.ts')
    const { report } = await import('../src/utils/applicationTraffic/report.ts')
    const { registerApplicationTraffic } = await import('../src/routes/applicationTraffic.ts')
    const app = Fastify()
    app.register(async instance => { registerApplicationTraffic(instance) }, { prefix: '/api' })
    await ensureApplicationTrafficSchema()
    await ensureApplicationTrafficSchema()
    const data = { host: 'shop.hanasand.com', backend: '10.1.1.9:8000', at: Date.now()-5000,
        bytes: 100, ms: 50, status: 200, visitor: '1'.repeat(40) }
    const payload = [data, data, { ...data, status: 404 }, { ...data, status: 503, ms: 500, visitor: '2'.repeat(40) },
        { ...data, host: 'shop.example.org', visitor: null },
        { ...data, host: 'fakeshop.hanasand.com' }, { ...data, backend: '10.1.1.9:9000' },
        { ...data, backend: '10.1.1.10:8000' }, { ...data, ms: 3600001 }]
    const url = '/api/vms/internal/application-traffic'
    assert.equal((await app.inject({ url, method: 'POST', payload })).statusCode, 404)
    const headers = { authorization: 'Bearer fixture' }
    assert.equal((await app.inject({ url, method: 'POST', headers, payload })).statusCode, 204)
    assert.equal((await query('SELECT * FROM application_traffic')).rowCount, 5)
    const response = await app.inject({ url: '/api/service-console/a/traffic?host=shop.hanasand.com&hours=1' })
    assert.equal(response.statusCode, 200)
    assert.equal(response.headers['cache-control'], 'private, no-store')
    assert(!response.payload.includes('10.1.1.9'))
    assert(!response.payload.includes(data.visitor))
    const result = response.json()
    assert.equal(result.total.requests, 4)
    assert.equal(result.total.visitors, 2)
    assert.equal(result.total.bytes, 400)
    assert.equal(result.total.server, 1)
    assert.equal(result.total.client, 1)
    assert.equal(result.total.p95, 500)
    assert.equal((await report('a','user','shop.example.org',1)).total.identified, 0)
    assert.equal((await report('a','other',data.host,1)).host, null)
    assert.equal((await report('a','user','fakeshop.hanasand.com',1)).host, null)
    assert.equal((await app.inject({ url: '/api/service-console/a/traffic', headers: { 'x-api-key':'key' } })).statusCode, 403)
    await query('UPDATE vm_public_ports SET guest_port=9001')
    assert.equal((await report('a','user',data.host,1)).host, null)
    await query('INSERT INTO application_stack_routes VALUES (1,\'user\',\'vm\',\'app\')')
    assert.equal((await report('a','user',data.host,1)).total.requests, 4)
    await query('UPDATE application_domains SET valid_until=null')
    assert.equal((await report('a','user','shop.example.org',1)).host, null)
    await query('UPDATE ai_deployments SET created_at=now()')
    assert.equal((await report('a','user',data.host,1)).total.requests, 0)
    await query('UPDATE application_traffic SET at=now()-interval \'2 days\'')
    await pruneTraffic()
    assert.equal((await query('SELECT * FROM application_traffic')).rowCount, 0)
    await app.close()
} finally {
    await query('ROLLBACK')
    await client.end()
}
