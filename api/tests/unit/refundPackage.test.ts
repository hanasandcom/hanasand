import { afterAll, expect, mock, test } from 'bun:test'
import type { FastifyReply, FastifyRequest } from 'fastify'

const original = globalThis.fetch
const key = process.env.STRIPE_SECRET_KEY
process.env.STRIPE_SECRET_KEY = 'sk_live_fixture'
let unused = false
const query = async (sql: string) => sql.includes('AS customer') && unused
    ? { rows: [{ id: 'sub_example', customer: 'customer' }], rowCount: 1 } : { rows: [], rowCount: 0 }
mock.module('#db', () => ({ default: query, withTransaction: (work: (q: typeof query) => unknown) => work(query) }))
mock.module('#utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: true, id: 'owner', authenticatedId: 'owner' }) }))
const { refundPackage } = await import('../../src/handlers/refundPackage.ts')
const mutations: string[] = []
globalThis.fetch = (async (url: string, init: RequestInit) => {
    if (init.method !== 'GET') mutations.push(init.method+' '+url.split('/v1/')[1])
    if (init.method === 'DELETE') return Response.json({ status: 'canceled' })
    if (url.endsWith('/refunds')) return Response.json({ id: 're_fixture', status: 'succeeded' })
    if (url.includes('/charges?')) return Response.json({data:[{ paid: true, payment_intent: 'pi', amount_refunded: 0, amount_captured: 4900 }]})
    if (url.includes('/invoices/')) return Response.json({
        id:'i', customer:'customer', subscription:'sub_example', billing_reason:'subscription_create', currency:'nok',
        status:'paid', amount_paid:4900, status_transitions:{paid_at:Math.floor(Date.now()/1000)},
        payments:{data:[{status:'paid',amount_paid:4900,payment:{payment_intent:'pi'}}]},
    })
    return Response.json({metadata:{user_id:'owner',plan_id:'workspace-package'},customer:'customer',status:'active',latest_invoice:'i'})
}) as unknown as typeof fetch
afterAll(() => {
    globalThis.fetch = original
    if (key === undefined) delete process.env.STRIPE_SECRET_KEY
    else process.env.STRIPE_SECRET_KEY = key
})
test('requires unused account and separate confirmation before refund then cancellation', async () => {
    const call = (confirmation?: string) => refundPackage({body:{confirmation}} as FastifyRequest, {header:()=>{}} as unknown as FastifyReply)
    expect(await call()).toEqual({eligible:false})
    unused = true
    const offer = await call() as {confirmation: string}
    expect(offer.confirmation).toBeTruthy()
    expect(await call('invalid')).toEqual({eligible:false})
    expect(mutations).toEqual([])
    expect(await call(offer.confirmation)).toEqual({refunded:true,closed:true})
    expect(mutations).toEqual(['POST refunds','DELETE subscriptions/sub_example'])
})
