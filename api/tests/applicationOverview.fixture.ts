import { mock } from 'bun:test'
import assert from 'node:assert/strict'
import pg from 'pg'
import Fastify from 'fastify'

const host = process.argv[2]
assert(host?.startsWith('/private/tmp/telemetry.'))
const client = new pg.Client({ host, port:54996, database:'postgres' })
await client.connect()
const query=client.query.bind(client)
const app=Fastify()
await query('BEGIN')
try {
    await query(`CREATE SCHEMA overview_test; SET LOCAL search_path TO overview_test;
        CREATE TABLE vms(name text,created_at timestamptz,owner text,created_by text,organization_id text,
            deleted_at timestamptz,delete_after timestamptz,primary_host text,access_users jsonb);
        CREATE TABLE vm_details(name text,created text);
        CREATE TABLE ai_deployments(id text,vm_name text,service_name text,owner_id text,started_by text,status text,
            access_policy text,created_at timestamptz,healthcheck_url text,guarded_release jsonb);
        CREATE TABLE ai_releases(deployment_id text,owner_id text,created_by text,vm_name text,status text,access_policy text);
        CREATE TABLE vm_public_ports(id bigint,name text,route_type text,vm_name text,created_by text,created_at timestamptz,guest_port int);
        CREATE TABLE application_stack_routes(route_id bigint,owner_id text,vm text,service text);
        CREATE TABLE application_domains(hostname text,route_id bigint,valid_until timestamptz);
        INSERT INTO vms VALUES('north',now()-interval '1 day','owner','owner',null,null,null,'local','[]');
        INSERT INTO vm_details VALUES('north','instance');
        INSERT INTO ai_deployments VALUES('run','north','shop','owner','owner','running','owner_only',now(),
            'http://127.0.0.1:3000/','{"vmCreated":"instance","revision":"abc123","branch":"main","environment":"production"}');
        INSERT INTO ai_releases VALUES('run','owner','owner','north','current','owner_only');
        INSERT INTO vm_public_ports VALUES(1,'shop','http','north','owner',now(),3000),
            (2,'stack','http','north','owner',now(),8080),(3,'other','http','north','other',now(),3000);
        INSERT INTO application_stack_routes VALUES(2,'owner','north','shop');
        INSERT INTO application_domains VALUES('store.example.org',2,now()+interval '1 hour'),('old.example.org',1,now())`)
    mock.module('#constants',()=>({default:{vm_host_id:'local'}}))
    mock.module('#db',()=>({default:query,queryOnce:query,
        tryWithDatabaseAdvisoryLock:async (_key: string,work: () => Promise<unknown>)=>({acquired:true,result:await work()})}))
    mock.module('#utils/auth/tokenWrapper.ts',()=>({default:async()=>({valid:true,id:'owner'})}))
    mock.module('../src/handlers/vms/publicPorts.ts',()=>({reservedServiceHostnames:['www']}))
    mock.module('#utils/recovery/sampleApplication.ts',()=>({sampleApplication:async()=>null,readFleet:async()=>{
        await query('UPDATE vms SET owner=\'other\'')
        return {services:[],gateway:8080}
    }}))
    await (await import('../src/utils/telemetry/store.ts')).ensureTelemetrySchema()
    const {registerApplicationOverview}=await import('../src/routes/applicationOverview.ts')
    registerApplicationOverview(app)
    const url='/service-console/run/overview'
    const response=await app.inject({url})
    assert.equal(response.statusCode,200,response.body)
    const summary=response.json()
    assert.equal(summary.release.revision,'abc123')
    assert.deepEqual(summary.domains.map((d: {site: string})=>d.site).sort(),['shop.hanasand.com','stack.hanasand.com'])
    assert.equal(summary.domains.find((d: {port: number})=>d.port===8080).domain,'store.example.org')
    assert.equal((await app.inject({url,headers:{'x-api-key':'invalid'}})).statusCode,403)
    assert.equal((await app.inject({url,method:'POST',payload:{}})).statusCode,409)
    assert.equal((await app.inject({url})).statusCode,404)
    console.log('Overview inventory, domains and ownership recheck passed')
} finally {
    await app.close()
    await query('ROLLBACK')
    await client.end()
}
