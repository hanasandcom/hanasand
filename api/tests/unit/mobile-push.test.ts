import { expect, test, mock } from 'bun:test'
import Fastify from 'fastify'

const device = '316bd0c7-d439-4e34-b6b3-2a9d8b2b6c2e'
const token = 'ExponentPushToken[synthetic_0123456789]'
const writes: unknown[][] = []
mock.module('#db', () => ({ queryOnce:async (_sql: string, params: unknown[]) => {
    writes.push(params)
    return {rows:[{device}]}
} }))
mock.module('#utils/auth/tokenWrapper.ts', () => ({default:async()=>({valid:true,id:'owner'})}))
mock.module('#utils/ai/repoCredentialCrypto.ts',()=>({
    encryptRepoSecret:(value: string)=>value===token?'encrypted':'unexpected',
    decryptRepoSecret:()=>token,
}))
const {registerMobilePush} = await import('../../src/routes/mobilePush.ts')
const {notify,validToken} = await import('../../src/utils/mobilePush.ts')

test('only explicit device consent persists a protected token and revocation is owner scoped',async()=>{
    const app = Fastify()
    registerMobilePush(app)
    const post = (payload: object,headers = {},action='register') => app.inject({url:'/mobile-push/'+action,method:'POST',payload,headers})
    expect((await post({device,token})).statusCode).toBe(400)
    expect((await post({device,token,consent:true},{'x-impersonation-token':'example'})).statusCode).toBe(403)
    expect(writes.length).toBe(0)
    expect((await post({device,token,consent:true})).statusCode).toBe(200)
    expect(writes[0]).not.toContain(token)
    expect(writes[0][3]).toBe('encrypted')
    expect((await post({device},{},'remove')).statusCode).toBe(200)
    expect(writes[1]).toEqual([device,'owner'])
    await app.close()
})

test('push payload contains a fixed inbox destination and opaque device, receipts resolve the ticket',async()=>{
    expect(validToken('https://example.test')).toBe(false)
    const request = (async(url: string, init: RequestInit)=>{
        const body = JSON.parse(String(init.body))
        expect(init.redirect).toBe('error')
        if (url.endsWith('/send')) {
            expect(body[0].data).toEqual({device,kind:'service-alert'})
            expect(body[0].to).toBe(token)
            expect(body[0].ttl).toBe(900)
            return Response.json({data:[{status:'ok',id:'ticket'}]})
        }
        expect(body).toEqual({ids:['ticket']})
        return Response.json({data:{ticket:{status:'error',details:{error:'DeviceNotRegistered'}}}})
    }) as typeof fetch
    const ticket = await notify(token,device,null,request)
    expect(ticket?.id).toBe('ticket')
    expect((await notify(token,device,ticket?.id,request))?.details?.error).toBe('DeviceNotRegistered')
})
