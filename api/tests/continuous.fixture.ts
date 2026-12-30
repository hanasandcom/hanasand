import { mock } from 'bun:test'
import assert from 'node:assert/strict'
import pg from 'pg'
const host=process.argv[2]
assert(host?.startsWith('/private/tmp/continuous.'))
const client=new pg.Client({host,port:54992,database:'postgres'})
await client.connect()
const query=client.query.bind(client)
await query('BEGIN')
try {
    await query(`CREATE SCHEMA fixture; SET LOCAL search_path TO fixture;
        CREATE TABLE vms(name text,created_at timestamptz,owner text,created_by text,organization_id text,
            deleted_at timestamptz,delete_after timestamptz,primary_host text,access_users jsonb,failover_enabled boolean);
        CREATE TABLE vm_details(name text,created text);
        CREATE TABLE ai_deployments(id text,vm_name text,service_name text,owner_id text,started_by text,status text,
            access_policy text,created_at timestamptz,healthcheck_url text,repository_id text,guarded_release jsonb);
        CREATE TABLE ai_releases(deployment_id text,owner_id text,created_by text,vm_name text,status text,access_policy text);
        CREATE FUNCTION vm_user_can_manage(text,text) RETURNS boolean AS $$ SELECT true $$ LANGUAGE sql;
        INSERT INTO vms VALUES('north',now()-interval '1 day','owner','owner',null,null,null,'local','[]',false);
        INSERT INTO vm_details VALUES('north','instance')`)
    mock.module('#constants',()=>({ default:{vm_host_id:'local'} }))
    mock.module('#db',()=>({ default:query, queryOnce:query,
        tryWithDatabaseAdvisoryLock:async(key: string,work: () => Promise<void>)=>{
            assert.equal(key,'vm-lifecycle:north')
            await work()
        }}))
    const image=(n: number)=>'sha256:'+String(n).repeat(64)
    async function deploy(n: number,branch='main') {
        await query('UPDATE ai_releases SET status=\'superseded\'')
        await query(`INSERT INTO ai_deployments VALUES($1,'north','app','owner','owner','running','owner_only',
            now()+$2::int*interval '1 second','http://127.0.0.1:3000/','repo',$3)`,[String(n),n,
            {repo:'org/app',branch,vmCreated:'instance',environment:'production',image:image(n),
                revision:String(n).repeat(40),configHash:'a'.repeat(64)}])
        await query('INSERT INTO ai_releases VALUES($1,\'owner\',\'owner\',\'north\',\'current\',\'owner_only\')',[String(n)])
        await query('UPDATE compose_continuous SET due=now()')
    }
    const state={stack:'a'.repeat(64),image:image(1),ready:true,plan:{},version:'b'.repeat(64)}
    let advances=0
    mock.module('#utils/compose/execute.ts',()=>({execute:async (_target: unknown,_owner: string,command: {action: string,image: string})=>{
        if (command.action==='inspect') return state
        advances++
        assert.equal((await query('SELECT enabled FROM compose_continuous')).rows[0].enabled,false)
        const rollback=command.image===image(3)
        if (!rollback) state.image=command.image
        return {...state,operation:rollback?'rollback':'advance',outcome:'completed'}
    }}))
    const { ensureContinuousSchema,follow,describe }=await import('../src/utils/continuous/store.ts')
    const { checkContinuous }=await import('../src/utils/continuous/worker.ts')
    const target={vm:'north',service:'app',port:'3000'}
    await ensureContinuousSchema()
    const receipt=state as unknown as Parameters<typeof follow>[3]
    await deploy(1)
    assert(!await follow('other',target,'1',receipt,true))
    assert(await follow('owner',target,'1',receipt,true))
    await checkContinuous()
    assert.equal(advances,0)
    await deploy(2)
    await checkContinuous()
    assert.equal(advances,1)
    assert.equal(state.image,image(2))
    await deploy(3)
    await checkContinuous()
    assert.equal(advances,2)
    assert.equal(state.image,image(2))
    const status=await describe('owner',target,'3',receipt)
    assert(!status.enabled && status.outcome.includes('restored'))
    await checkContinuous()
    assert.equal(advances,2)
    assert(await follow('owner',target,'3',receipt,true))
    await deploy(4,'other')
    await checkContinuous()
    assert.equal(advances,2)
    assert(!(await describe('owner',target,'4',receipt)).enabled)
    console.log('Continuous deployment fixture passed')
} finally {
    await query('ROLLBACK')
    await client.end()
}
