import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'

const target = { vm: 'north', service: 'shop', port: '3000' }
let checks = 0
let managed = true
let changed = false
let busy = false
let executed = 0
const events: string[] = []
mock.module('#utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: true, id: 'owner' }) }))
mock.module('#utils/recovery/store.ts', () => ({
    ownedTarget: async (deployment: string, owner: string) => {
        checks++
        if (owner !== 'owner' || deployment !== 'launch') return null
        return changed && checks === 2 ? null : target
    },
}))
mock.module('#utils/compose/execute.ts', () => ({
    execute: async (_target: unknown, _owner: string, action: { action: string }) => {
        executed++
        return { operation: action.action, outcome: 'completed' }
    },
}))
mock.module('#utils/systemEvent.ts', () => ({
    recordSystemEvent: async (_req: unknown, input: { actionType: string }) => events.push(input.actionType),
}))
mock.module('#db', () => ({
    default: async () => ({ rows: managed ? [{}] : [] }),
    tryWithDatabaseAdvisoryLock: async (key: string, run: () => Promise<void>) => {
        expect(key).toBe('vm-lifecycle:north')
        if (busy) return { acquired: false }
        await run()
        return { acquired: true }
    },
}))
const { registerApplicationCompose } = await import('../../src/routes/applicationCompose.ts')
const app = Fastify()
registerApplicationCompose(app)
beforeEach(() => {
    checks = 0
    changed = false
    executed = 0
    managed = true
    busy = false
    events.length = 0
})
afterAll(async () => { await app.close(); mock.restore() })
const submit = (headers = {}, payload: object = { action: 'inspect' }, id = 'launch') =>
    app.inject({ method: 'POST', url: '/applications/' + id + '/compose', headers, payload })

test('requires the owner session and a dedicated VM before invoking the guest', async () => {
    for (const headers of [{ 'x-impersonation-token': 'token' }, { 'x-api-key': 'token' }, { 'x-organization-id': 'other' },
        { 'sec-fetch-site': 'cross-site' }]) expect((await submit(headers)).statusCode).toBe(403)
    expect(checks).toBe(0)
    expect((await submit({}, { action: 'inspect' }, 'other')).statusCode).toBe(404)
    managed = false
    expect((await submit()).statusCode).toBe(403)
    expect(executed).toBe(0)
})
test('refuses a changed launch or competing action', async () => {
    changed = true
    expect((await submit()).statusCode).toBe(409)
    busy = true
    expect((await submit()).statusCode).toBe(409)
    expect(executed).toBe(0)
})
test('rejects arbitrary commands and records authorized changes', async () => {
    expect((await submit({}, { action: 'inspect', script: 'unexpected' })).statusCode).toBe(400)
    expect(executed).toBe(0)
    expect((await submit()).statusCode).toBe(200)
    expect((await submit({}, { action: 'stop', version: 'a'.repeat(64), confirm: 'stop shop on north' })).statusCode).toBe(202)
    expect(executed).toBe(2)
    expect(events).toEqual(['vm.compose.stop.requested','vm.compose.stop.completed'])
})
