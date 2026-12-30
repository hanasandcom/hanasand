import { expect, mock } from 'bun:test'
import Fastify from 'fastify'

const target = { vm:'north',service:'shop',port:'3000' }
const body = { type:'http',name:'shop-app',port:8080,version:'a'.repeat(64),confirm:'shop-app.hanasand.com' }
let writes = 0
let allowed = true
let locked = false
let busy = false
let current = true
let available = true
let inspect = {ready:true,stopped:false,outcome:'completed',version:body.version,plan:{publicHttp:true,port:8080}}
mock.module('#utils/auth/tokenWrapper.ts',()=>({default:async()=>({valid:allowed,id:'owner'})}))
mock.module('#utils/recovery/store.ts',()=>({ownedTarget:async (id: string,owner: string)=>
    id==='run' && owner==='owner' && (current || !locked) ? target : null}))
mock.module('#utils/compose/execute.ts',()=>({execute:async()=>{
    expect(locked).toBeTrue()
    if (!available) throw Error('internal failure')
    return inspect
}}))
mock.module('../src/handlers/vms/publicPorts.ts',()=>({postVmPublicPort:async (req: any,res: any)=>{
    expect(locked).toBeTrue()
    expect(req.params.id).toBe('north')
    expect(req.body).toEqual(body)
    writes++
    return res.code(201).send({ok:true})
}}))
mock.module('#db',()=>({default:async()=>({rows:[{}]}),
    tryWithDatabaseAdvisoryLock:async (key: string,work: () => Promise<void>)=>{
        expect(key).toBe('vm-lifecycle:north')
        if (busy) return {acquired:false}
        locked=true
        try { await work() } finally { locked=false }
        return {acquired:true}
    }}))
const {registerComposePublication}=await import('../src/routes/composePublication.ts')
const api=Fastify()
registerComposePublication(api)
const submit = async (status: number,patch: Record<string,unknown>={},headers: Record<string,string>={},vm='north')=>{
    const response=await api.inject({method:'POST',url:'/applications/run/publish/'+vm,payload:{...body,...patch},headers})
    expect(response.statusCode).toBe(status)
    expect(response.headers['cache-control']).toContain('no-store')
}
try {
    allowed=false
    await submit(401)
    allowed=true
    for (const h of ['x-organization-id','x-api-key','x-impersonating-id']) await submit(403,{},{[h]:'other'})
    await submit(403,{}, {'sec-fetch-site':'cross-site'})
    await submit(404,{}, {},'south')
    await submit(400,{game:'minecraft'})
    await submit(400,{confirm:''})
    await submit(400,{type:'tcp'})
    await submit(409,{version:'b'.repeat(64)})
    await submit(409,{port:8081})
    current=false
    await submit(409)
    current=true
    busy=true
    await submit(409)
    busy=false
    available=false
    await submit(409)
    available=true
    const original=inspect
    for (const patch of [{ready:false},{stopped:true},{outcome:'failed'},{plan:{publicHttp:false,port:8080}}]) {
        inspect={...original,...patch}
        await submit(409)
    }
    inspect=original
    expect(writes).toBe(0)
    await submit(201)
    expect(writes).toBe(1)
    console.log('19 publication cases passed')
} finally { await api.close() }
