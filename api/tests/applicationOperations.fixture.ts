// Run in its own Bun process so auth and database mocks never leak into other suites.
import { mock } from 'bun:test'
import assert from 'node:assert/strict'
import Fastify from 'fastify'

let owner = 'alice'
let locked = false
let samples = 0
let eligible = true
let rotate = false
mock.module('#utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: !!owner, id: owner }) }))
mock.module('#utils/telemetry/store.ts', () => ({ history: async () => null, configure: async () => false }))
mock.module('#db', () => ({
    tryWithDatabaseAdvisoryLock: async (key: string, work: () => Promise<unknown>) => {
        assert.equal(key, 'vm-lifecycle:vm')
        if (locked) return { acquired: false }
        return { acquired: true, result: await work() }
    },
}))
mock.module('#utils/recovery/store.ts', () => ({
    ownedTarget: async (id: string, user: string) => {
        assert.equal(id, 'd1')
        assert.equal(user, owner)
        return eligible ? { vm: 'vm', service: 'svc', port: '8080' } : null
    },
}))
mock.module('#utils/recovery/sampleApplication.ts', () => ({
    sampleApplication: async (...args: string[]) => {
        assert.deepEqual(args, ['vm', 'svc', '8080'])
        samples++
        if (rotate) eligible = false
        return { cpu: 1 }
    },
}))
const { registerApplicationOperations } = await import('../src/routes/applicationOperations.ts')
const app = Fastify()
registerApplicationOperations(app)
const poll = (headers = {}) => app.inject({ method: 'POST', url: '/service-console/d1/operations', headers, payload: {} })
for (const header of ['x-organization-id', 'x-api-key', 'x-impersonation-token', 'x-impersonating-id', 'sec-fetch-site']) {
    assert.equal((await poll({ [header]: 'cross-site' })).statusCode, 403)
}
for (const method of ['GET', 'POST'] as const) {
    const response = await app.inject({ method, url: '/service-console/d1/telemetry', headers: { 'x-organization-id': 'other' } })
    assert.equal(response.statusCode, 403)
}
owner = ''
assert.equal((await poll()).statusCode, 403)
owner = 'alice'
eligible = false
assert.equal((await poll()).statusCode, 409)
eligible = true
locked = true
assert.equal((await poll()).statusCode, 409)
assert.equal(samples, 0)
owner = 'bob'
locked = false
rotate = true
const changed = await poll()
assert.equal(changed.statusCode, 409)
assert.equal(changed.json().cpu, undefined)
owner = 'carol'
rotate = false
eligible = true
const result = await poll()
assert.equal(result.statusCode, 200)
assert.equal(result.json().cpu, 1)
assert.equal(result.headers['cache-control'], 'private, no-store')
assert.equal((await poll()).statusCode, 429)
assert.equal(samples, 2)
await app.close()
