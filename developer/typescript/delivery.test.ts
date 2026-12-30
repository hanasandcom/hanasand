import { expect, test } from 'bun:test'
import { Delivery } from './index'

test('scoped requests reject redirects and malformed deployment revisions',async()=>{
    const original=globalThis.fetch
    const methods:string[]=[]
    try {
        globalThis.fetch=(async (_url,init)=>{
            expect(init.redirect).toBe('error')
            methods.push(init.method)
            return Response.json({})
        }) as typeof fetch
        const client = new Delivery('hdeploy_'+'b'.repeat(64))
        await client.status()
        await client.configure({port:3000,healthPath:'/ready'})
        await client.deploy('a'.repeat(40))
        await client.clear()
        expect(()=>client.deploy('main')).toThrow()
        expect(methods).toEqual(['GET','PUT','POST','DELETE'])
    } finally { globalThis.fetch=original }
})
