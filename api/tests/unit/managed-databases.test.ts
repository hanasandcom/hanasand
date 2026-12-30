import { expect, test } from 'bun:test'
import { parseIntent, parseStatus } from '../../src/utils/managedDatabases/policy.ts'
import { databaseGuest } from '../../src/utils/managedDatabases/guest.ts'

const snapshot='backup-1900000000000-12345678'
const restore={engine:'postgres',action:'restore',snapshot,confirm:'restore postgres cloud/shop'}

test('database consent binds the engine, service, VM and restore snapshot',()=>{
    const good=parseIntent(restore,'cloud','shop')
    expect(good?.snapshot).toBe(snapshot)
    expect(good?.network).toMatch(/^hdb-[0-9a-f]{24}$/)
    expect(parseIntent({...restore,engine:'redis'},'cloud','shop')).toBeUndefined()
    expect(parseIntent(restore,'cloud','worker')).toBeUndefined()
    expect(parseIntent(restore,'other','shop')).toBeUndefined()
    for (const value of ['../backup','backup-1900000000000-12345678/../../etc','',null]) {
        expect(parseIntent({...restore,snapshot:value},'cloud','shop')).toBeUndefined()
    }
    for (const action of ['reveal','backup','create','start','remove']) {
        expect(parseIntent({...restore,action},'cloud','shop')).toBeUndefined()
    }
    const status={engine:'redis',action:'status'}
    expect(parseIntent(status,'cloud','shop')?.network).toBe(good?.network)
    expect(parseIntent(status,'preview-cloud','shop')).toBeUndefined()
    expect(parseIntent(status,'cloud','../worker')).toBeUndefined()
})

test('guest results cannot smuggle credentials into status or inject paths',()=>{
    expect(parseStatus(JSON.stringify({state:'ready',backups:[snapshot],password:'unexpected'}))).toEqual({state:'ready',backups:[snapshot]})
    for (const backups of [['/tmp'],[snapshot,snapshot,snapshot,snapshot],null]) {
        expect(()=>parseStatus(JSON.stringify({state:'ready',backups}))).toThrow()
    }
})

test('guest script compiles and rejects invalid engine before touching Docker',()=>{
    const args=['python3','-I','-c']
    expect(Bun.spawnSync([...args,'import sys; compile(sys.stdin.read(),"database","exec")'],{stdin:Buffer.from(databaseGuest)}).exitCode).toBe(0)
    const result=Bun.spawnSync([...args,databaseGuest,'hdb-'+'a'.repeat(24),'scope','invalid','create',''])
    expect(result.exitCode).not.toBe(0)
    expect(result.stdout.length).toBe(0)
})
