import { afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { createHmac } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'

let userExists = true
let failWrite = false
let events = new Map<string, string>()
let writes: string[] = []
let entitlementQuotas: string[] = []
const query = async (sql: string, params: unknown[] = []) => {
    if (sql.includes('INSERT INTO stripe_webhook_events')) {
        const id = String(params[0])
        if (events.has(id)) return { rows: [], rowCount: 0 }
        events.set(id, String(params[2]))
    } else if (sql.includes('UPDATE stripe_webhook_events')) events.set(String(params[0]), String(params[1]))
    else if (sql.includes('FROM container_subscriptions')) return { rows: [], rowCount: 0 }
    else if (sql.includes('FROM users')) return { rows: userExists ? [{ id: 'member' }] : [], rowCount: userExists ? 1 : 0 }
    else if (sql.includes('SELECT user_id, plan_id')) return { rows: [], rowCount: 0 }
    else if (sql.includes('INSERT INTO billing_')) {
        if (failWrite) throw new Error('Database unavailable')
        if (sql.includes('billing_entitlements')) { writes.push(String(params[2])); entitlementQuotas.push(String(params[3])) }
        else writes.push('write')
    }
    return { rows: [{}], rowCount: 1 }
}
mock.module('../../src/utils/db.ts', () => ({ default: query, withDatabaseAdvisoryLock: async (_key: string, work: () => Promise<unknown>) => work(), withTransaction: async (work: (txQuery: typeof query) => Promise<unknown>) => {
    const savedEvents = new Map(events), savedWrites = [...writes]
    try { return await work(query) } catch (error) { events = savedEvents; writes = savedWrites; throw error }
} }))
mock.module('../../src/handlers/containerBilling.ts', () => ({ applyContainerStripeEvent: async () => false }))
mock.module('../../src/utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: false }) }))
const { receiveStripeWebhook } = await import('../../src/handlers/billing.ts')
const secret = 'webhook-unit-test-secret'
const previousSecret = 'webhook-previous-unit-test-secret'

const originalKey = process.env.STRIPE_SECRET_KEY
afterEach(() => {
    if (originalKey === undefined) delete process.env.STRIPE_SECRET_KEY
    else process.env.STRIPE_SECRET_KEY = originalKey
})
beforeEach(() => { process.env.STRIPE_SECRET_KEY = 'sk_test_fixture'; process.env.STRIPE_WEBHOOK_SECRET = secret; process.env.STRIPE_WEBHOOK_SECRET_PREVIOUS = previousSecret; userExists = true; failWrite = false; events = new Map(); writes = []; entitlementQuotas = [] })
async function deliver(type = 'customer.subscription.deleted', validSignature = true, signingSecret = secret, planId = 'monitoring', paid = true) {
    const body = JSON.stringify({ id: 'evt_test', livemode: false, type, data: { object: { payment_status: paid ? 'paid' : 'unpaid', id: 'sub_test', customer: 'cus_test', subscription: 'sub_test', status: 'active', metadata: { user_id: 'member', plan_id: planId } } } })
    const timestamp = Math.floor(Date.now() / 1000)
    const digest = createHmac('sha256', signingSecret).update(`${timestamp}.${body}`).digest('hex')
    const req = { body, headers: { 'stripe-signature': `t=${timestamp},v1=${validSignature ? digest : '00'}` } } as unknown as FastifyRequest
    let status = 200, payload: unknown
    const reply = { status(code: number) { status = code; return this }, send(value: unknown) { payload = value; return value } } as unknown as FastifyReply
    await receiveStripeWebhook(req, reply)
    return { status, payload }
}

test('rejects invalid signatures without touching billing', async () => {
    expect((await deliver(undefined, false)).status).toBe(400)
    expect(events.size).toBe(0)
})
test('accepts the previous webhook secret during endpoint migration', async () => {
    expect(await deliver(undefined, true, previousSecret)).toEqual({ status: 200, payload: { received: true } })
    expect(events.size).toBe(1)
})
test('stops accepting the previous secret after the overlap is removed', async () => {
    delete process.env.STRIPE_WEBHOOK_SECRET_PREVIOUS
    expect((await deliver(undefined, true, previousSecret)).status).toBe(400)
    expect(events.size).toBe(0)
})
for (const type of ['checkout.session.completed', 'customer.subscription.deleted']) {
    test(`acknowledges ${type} for erased accounts without restoring their data`, async () => {
        userExists = false
        expect(await deliver(type)).toEqual({ status: 200, payload: { received: true, ignored: true } })
        expect(writes).toEqual([])
        expect(events.get('evt_test')).not.toContain('member')
    })
}
test('applies cancellation once and does not repeat it on duplicate delivery', async () => {
    await deliver()
    expect(writes).toEqual(['write', 'write', 'false'])
    expect((await deliver()).payload).toEqual({ received: true, duplicate: true })
    expect(writes).toHaveLength(3)
})
test('maps each paid threat feed tier to its server-enforced result quota', async () => {
    for (const [plan, limit] of [['threat-feed-1000', 1000], ['threat-feed-2000', 2000], ['threat-feed-5000', 5000], ['threat-feed-10000', 10000]]) {
        await deliver('checkout.session.completed', true, secret, plan)
        expect(entitlementQuotas.at(-1)).toBe(JSON.stringify({ feedResults: limit }))
        events = new Map()
        entitlementQuotas = []
    }
})
test('failed processing rolls back its event receipt so a retry can succeed', async () => {
    failWrite = true
    await expect(deliver('checkout.session.completed')).rejects.toThrow('Database unavailable')
    expect(events.size).toBe(0)
    failWrite = false
    expect((await deliver('checkout.session.completed')).status).toBe(200)
    expect(writes).toEqual(['write', 'write', 'true'])
})

test('rejects sandbox events in live mode before recording them', async () => {
    process.env.STRIPE_SECRET_KEY = 'sk_live_fixture'
    expect((await deliver()).status).toBe(400)
    expect(events.size).toBe(0)
})

test('unpaid checkout cannot grant monitoring', async () => {
    expect((await deliver('checkout.session.completed', true, secret, 'monitoring', false)).status).toBe(200)
    expect(writes).toEqual([])
})
