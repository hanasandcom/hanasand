import { beforeEach, expect, mock, test } from 'bun:test'

let user: string | null = 'owner'
let vm: Record<string, unknown> | null
let purchase: Record<string, unknown>
let subscription: Record<string, unknown>
let calls = 0
let limit: number | null = null
const holds = new Map<string,number>()
let premium: unknown
let policyCalls: boolean[] = []
const id = '11111111-1111-4111-8111-111111111111'
mock.module('../../src/utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: Boolean(user), id: user }) }))
mock.module('../../src/utils/vms/failover.ts', () => ({ assertFailoverAvailable: async () => 'ovhcloud' }))
mock.module('../../src/utils/vms/ensureAlwaysRunning.ts', () => ({ applyAlwaysRunning: async (_vm: unknown, enabled: boolean) => { policyCalls.push(enabled) } }))
mock.module('../../src/utils/db.ts', () => ({
    withDatabaseAdvisoryLock: async (_key: string, work: () => Promise<unknown>) => work(),
    withTransaction: async (work: (query: unknown) => Promise<unknown>) => work((await import('../../src/utils/db.ts')).default),
    default: async (sql: string, values: unknown[] = []) => {
        if (sql.includes('WITH recurring')) {
            const pending = [...holds].reduce((sum,[key,value])=>sum+(key===values[1]?0:value),0)
            return {rows:[{cap:limit,recurring:199,pending,unknown:false}]}
        }
        if (sql.startsWith('INSERT INTO billing_checkout_holds')) {
            holds.set(String(values[1]),Number(values[2]))
            return {rowCount:1}
        }
        if (sql.includes('billing_checkout_limits')) {
            if (sql.startsWith('DELETE')) limit = null
            if (sql.startsWith('INSERT')) limit = Number(values[1])
            return { rows: [{ limit_nok: limit }] }
        }
        if (sql.startsWith('UPDATE container_subscriptions')) { purchase.status = values[2]; return { rows: [] } }
        if (sql.startsWith('UPDATE vms SET')) { premium = values[2]; return { rows: [] } }
        if (sql.startsWith('SELECT 1 FROM container_subscriptions')) return { rows: purchase.status === 'active' ? [{}] : [] }
        if (sql.includes('FROM container_subscriptions')) return { rows: [purchase] }
        if (sql.includes('FROM vms')) return { rows: vm && (!sql.includes('owner = $2') || values[1] === vm.owner) ? [vm] : [] }
        return { rows: [] }
    },
}))
const { containerCheckoutBody, validContainerSubscription, createContainerCheckout, applyContainerStripeEvent } = await import('../../src/handlers/containerBilling.ts')
const realFetch = globalThis.fetch
beforeEach(() => {
    process.env.CONTAINER_HOST_OPTIONS_ENABLED = 'true'
    limit = null
    holds.clear()
    user = 'owner'; calls = 0; premium = undefined; policyCalls = []
    vm = { name: 'example-container', owner: 'owner', primary_host: 'inspur', deleted_at: null, always_running_premium: false }
    purchase = { id, vm_name: vm.name, user_id: 'owner', feature: 'failover', status: 'pending', stripe_subscription_id: 'sub_example' }
    subscription = { id: 'sub_example', status: 'active', metadata: { container_purchase_id: id }, items: { data: [{ quantity: 1, price: { unit_amount: 4900, currency: 'nok', recurring: { interval: 'month', interval_count: 1 } } }] } }
})
function reply() {
    return { statusCode: 200, value: undefined as unknown, status(code: number) { this.statusCode = code; return this }, send(value: unknown) { this.value = value; return this } }
}
async function event(type = 'checkout.session.completed', payload: Record<string,unknown> = { subscription: 'sub_example', metadata: { container_purchase_id: id } }) {
    const previous = process.env.STRIPE_SECRET_KEY
    process.env.STRIPE_SECRET_KEY = 'sk_test_not_a_real_key'
    globalThis.fetch = (async () => { calls++; return Response.json(subscription) }) as typeof fetch
    try { return await applyContainerStripeEvent(type, payload) }
    finally { globalThis.fetch = realFetch; if (previous === undefined) delete process.env.STRIPE_SECRET_KEY; else process.env.STRIPE_SECRET_KEY = previous }
}
test('only failover is sold as a 49 NOK monthly container option', () => {
    const body = containerCheckoutBody({ id, userId: 'owner', vmName: 'example-container', feature: 'failover', site: 'https://example.com' })
    expect(body.get('line_items[0][price_data][unit_amount]')).toBe('4900')
    expect(body.get('line_items[0][price_data][currency]')).toBe('nok')
    expect(body.get('line_items[0][price_data][recurring][interval]')).toBe('month')
    expect(body.get('subscription_data[metadata][container_purchase_id]')).toBe(id)
})
test('unpaid, wrong-price, wrong-currency, multiple-item and yearly subscriptions do not grant access', () => {
    expect(validContainerSubscription('failover', subscription)).toBe(true)
    expect(validContainerSubscription('always_running', subscription)).toBe(false)
    for (const value of [
        { ...subscription, status: 'trialing' }, { ...subscription, status: 'past_due' },
        { ...subscription, items: { data: [{ quantity: 1, price: { unit_amount: 49, currency: 'nok', recurring: { interval: 'month' } } }] } },
        { ...subscription, items: { data: [{ quantity: 1, price: { unit_amount: 4900, currency: 'usd', recurring: { interval: 'month' } } }] } },
        { ...subscription, items: { data: [{ quantity: 1, price: { unit_amount: 4900, currency: 'nok', recurring: { interval: 'month', interval_count: 12 } } }] } },
        { ...subscription, items: { data: [{}, {}] } },
    ]) expect(validContainerSubscription('failover', value)).toBe(false)
})
test('checkout requires authentication, ownership, and no existing entitlement', async () => {
    const request = { body: { vmName: 'example-container', feature: 'failover' }, log: { error() {} } }
    user = null
    let res = reply(); await createContainerCheckout(request as never, res as never); expect(res.statusCode).toBe(401)
    user = 'someone-else'
    res = reply(); await createContainerCheckout(request as never, res as never); expect(res.statusCode).toBe(404)
    user = 'owner'; vm!.failover_premium = true
    res = reply(); await createContainerCheckout(request as never, res as never); expect(res.statusCode).toBe(409)
})
test('checkout rejects the obsolete paid always-running option before contacting Stripe', async () => {
    const request = { body: { vmName: 'example-container', feature: 'always_running' }, log: { error() {} } }
    const res = reply()
    await createContainerCheckout(request as never, res as never)
    expect(res.statusCode).toBe(400)
    expect(calls).toBe(0)
})
test('valid payment grants only its container entitlement', async () => {
    expect(await event()).toBe(true)
    expect(premium).toBe(true)
    expect(policyCalls).toEqual([])
})
test('an active subscription with an invalid amount stays invalid in storage', async () => {
    subscription.items = { data: [{ quantity: 1, price: { unit_amount: 1, currency: 'nok', recurring: { interval: 'month' } } }] }
    await event()
    expect(purchase.status).toBe('invalid')
    expect(premium).toBe(false)
})
test('cancellation removes the entitlement, and a stale checkout cannot restore it', async () => {
    subscription.status = 'canceled'
    await event('customer.subscription.deleted', subscription)
    expect(calls).toBe(0)
    expect(premium).toBe(false)
    expect(policyCalls).toEqual([])
    await event()
    expect(calls).toBe(1)
    expect(premium).toBe(false)
})
test('a deleted container identity never grants a recreated name access', async () => {
    purchase.vm_name = null
    await event()
    expect(premium).toBeUndefined()
    expect(policyCalls).toEqual([])
})

test('checkout limit accepts zero, rejects invalid changes and blocks new purchases', async () => {
    const { setCheckoutLimit } = await import('../../src/handlers/billingControls.ts')
    const save = async (limit: unknown) => {
        const res = reply()
        await setCheckoutLimit({ headers: {}, body: { limit } } as never, res as never)
        return res.statusCode
    }
    expect(await save(0)).toBe(200)
    for (const invalid of [-1, 1.5, '50', 1000000]) expect(await save(invalid)).toBe(400)
    const res = reply()
    await createContainerCheckout({ body: { vmName: 'example-container', feature: 'failover' } } as never, res as never)
    expect(res.statusCode).toBe(403)
    expect(await save(null)).toBe(200)
    expect(limit).toBeNull()
})

test('monthly guard counts active and pending amounts, admitting an identical retry once', async () => {
    const {reserve,fitsBudget} = await import('../../src/handlers/billingSpend.ts')
    limit = 297
    expect(await reserve('owner','one',49,1234)).toBe(true)
    expect(await reserve('owner','one',49,1234)).toBe(true)
    expect(await reserve('owner','two',49,1234)).toBe(true)
    expect(await reserve('owner','three',1,1234)).toBe(false)
    expect(fitsBudget({limit:500,recurring:0,pending:0,unknown:true},1)).toBe(false)
    limit = null
    expect(await reserve('owner','three',499,1234)).toBe(true)
})

test('reservation route refuses forged totals and keys outside the web namespace', async () => {
    const { reserveCheckout } = await import('../../src/handlers/billingSpend.ts')
    const attempt = async (total: number,key: string) => {
        const res = reply()
        await reserveCheckout({headers:{},body:{plan:'monitoring',total,key}} as never,res as never)
        return res.statusCode
    }
    expect(await attempt(1,'a'.repeat(64))).toBe(400)
    expect(await attempt(499,'container-test')).toBe(400)
    limit = 697
    expect(await attempt(499,'a'.repeat(64))).toBe(422)
    limit = 698
    expect(await attempt(499,'a'.repeat(64))).toBe(200)
})

test('alerts are account-scoped and cannot overwrite the checkout limit',async()=>{
    const {setCheckoutLimit} = await import('../../src/handlers/billingControls.ts')
    limit = 199
    async function save(body: object,headers = {}) {
        const res = reply()
        await setCheckoutLimit({body,headers} as never,res as never)
        return res
    }
    expect((await save({alertThreshold:0})).value).toEqual({alertThreshold:0})
    expect((await save({alertThreshold:95})).value).toEqual({alertThreshold:95})
    for (const alertThreshold of [null,'80',-1,99,101]) expect((await save({alertThreshold})).statusCode).toBe(400)
    expect((await save({alertThreshold:90,limit:null})).statusCode).toBe(400)
    expect((await save({alertThreshold:90},{'x-impersonation-token':'test'})).statusCode).toBe(403)
    user = null
    expect((await save({alertThreshold:90})).statusCode).toBe(401)
    expect(limit).toBe(199)
})
