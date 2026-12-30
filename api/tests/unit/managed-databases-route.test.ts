import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'

const actor = 'owner'
let sleeping=false
let due=false
let reads = 0
let executions = 0
let moved = false
let missingAudit = false
let uuid = 'uuid'
let replaced = false
const events: string[] = []
const password = 'synthetic-test-credential'

mock.module('#constants', () => ({default:{vm_host_id:'host'}}))
mock.module('#utils/auth/tokenWrapper.ts', () => ({default:async()=>({valid:true,id:actor,authenticatedId:actor})}))
mock.module('#db', () => ({
    default: async (_query: string, params: string[]) => {
        if (due && _query.includes('SELECT p.*')) return {rows:[{
            vm:'coast',service:'shop',owner_id:actor,scope:databaseScope(actor,'coast','uuid','shop','redis'),engine:'redis',
        }]}
        if (due && _query.includes('RETURNING vm')) return {rows:[{vm:'coast'}]}
        if (due && _query.includes('SELECT d.id')) return {rows:[{id:'release'}]}
        if (_query.includes('managed_database_schedules')) return {rows:[]}
        expect(params).toEqual(['release',actor,'host'])
        reads++
        return { rows:moved && reads>1 ? [] : [{vm:'coast',service:'shop',created:'timestamp'}] }
    },
    tryWithDatabaseAdvisoryLock: async (key: string, run: () => Promise<unknown>) => {
        expect(['vm-lifecycle:coast','scheduled-database:host']).toContain(key)
        return { acquired:true, result:await run() }
    },
}))
mock.module('#utils/managedDatabases/runtime.ts', () => ({
    identity:async()=>{if(sleeping) throw Error(); return uuid},
    execute:async()=>{ executions++; return {state:'ready',backups:[]} },
    readPassword:async()=>{ if (replaced) uuid='new'; return password },
}))
mock.module('#utils/systemEvent.ts',()=>({
    recordSystemEvent:async(_req: unknown,event: {actionType: string})=>{
        events.push(JSON.stringify(event))
        if (missingAudit && event.actionType.endsWith('.completed')) throw Error()
    },
}))

const {registerManagedDatabases}=await import('../../src/routes/managedDatabases.ts')
const {pollDatabaseSchedules,databaseScope}=await import('../../src/utils/managedDatabases/schedules.ts')
const app=Fastify()
registerManagedDatabases(app)
afterAll(async()=>{await app.close(); mock.restore()})
beforeEach(()=>{
    due=sleeping=false
    events.length=0
    reads=executions=0
    moved=missingAudit=replaced=false
    uuid='uuid'
})
const submit=(headers={},action='reveal')=>app.inject({method:'POST',url:'/service-console/release/databases',
    headers,payload:{engine:'redis',action,confirm:action+' redis coast/shop'}})

test('refuses impersonation, workspace credentials and changes after taking the VM lock',async()=>{
    for (const headers of [{'x-api-key':'x'},{'x-impersonation-token':'x'},{'x-organization-id':'org'},{'sec-fetch-site':'cross-site'}]) {
        expect((await submit(headers)).statusCode).toBe(403)
    }
    expect(reads).toBe(0)
    moved=true
    expect((await submit()).statusCode).toBe(409)
    expect(executions).toBe(0)
})
test('only audited reveals return a credential',async()=>{
    const status=await submit({},'status')
    expect(status.statusCode).toBe(200)
    expect(status.body).not.toContain(password)
    const response=await submit()
    expect(response.statusCode).toBe(200)
    expect(response.headers['cache-control']).toContain('no-store')
    expect(response.json().password).toBe(password)
    expect(events).toHaveLength(2)
    expect(events.join('')).not.toContain(password)
})
test('drops credentials on changed VM identity or audit failure',async()=>{
    missingAudit=true
    const failed=await submit()
    expect(failed.statusCode).toBe(409)
    expect(failed.body).not.toContain(password)
    missingAudit=false
    replaced=true
    const changed=await submit()
    expect(changed.statusCode).toBe(409)
    expect(changed.body).not.toContain(password)
    expect(events.join('')).not.toContain(password)
})

test('schedule polls never wake a guest or transfer consent to a replacement VM',async()=>{
    due=true
    sleeping=true
    await pollDatabaseSchedules()
    expect(executions).toBe(0)
    sleeping=false
    uuid='replacement'
    await pollDatabaseSchedules()
    expect(executions).toBe(0)
    uuid='uuid'
    await pollDatabaseSchedules()
    expect(executions).toBe(1)
})

test('rotation is audited without credential values',async()=>{
    const response=await submit({},'rotate')
    expect(response.statusCode).toBe(200)
    expect(events.join('')).toContain('vm.database.rotate.completed')
    expect(events.join('')).not.toContain(password)
    expect(response.body).not.toContain(password)
})
