import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'

let state = 'Running'
let owner = 'owner'
let host = 'inspur'
let deletion = false
let marker = false
let confirm = true
const actions: string[] = []
const cache: string[] = []
const forwarded: string[] = []

mock.module('../../src/constants.ts', () => ({ default: { vm_host_id: 'inspur' } }))
mock.module('../../src/utils/auth/tokenWrapper.ts', () => ({ default: async (req: any) => ({ valid: true, id: req.headers.id }) }))
mock.module('../../src/utils/auth/organizationPageAccess.ts', () => ({ default: async () => ({ valid: false }) }))
mock.module('../../src/utils/vms/access.ts', () => ({ hasVmAccess: async (_: string, id: string, manage: boolean) => manage && id === 'manager' }))
mock.module('../../src/utils/vms/lifecycleLock.ts', () => ({ vmLifecycleLock: async (_: string, run: () => Promise<unknown>) => run() }))
mock.module('../../src/utils/vms/status.ts', () => ({ invalidateLiveVmStatus: () => {} }))
mock.module('../../src/utils/systemEvent.ts', () => ({ recordSystemEvent: async () => {} }))
mock.module('../../src/utils/db.ts', () => ({ default: async (sql: string, params: string[]) => {
    if (sql.includes('UPDATE vm_details')) cache.push(params[1])
    return { rows: [{ name: 'example', primary_host: host, owner, delete_after: deletion ? 'scheduled' : null }] }
} }))
mock.module('../../src/utils/vms/hostTransport.ts', () => ({ internalHostFetch: async (_: string, path: string) => {
    forwarded.push(path)
    return Response.json({ ok: true })
} }))
mock.module('../../src/utils/vms/lxd.ts', () => ({
    getLocalLxdInstance: async () => ({ status: state, config: marker ? { 'user.hanasand.delete_after': 'scheduled' } : {} }),
    lxdRequest: async (path: string, options: { method: string, body: { action: string } }) => {
        expect(path).toBe('/1.0/instances/example/state')
        expect(options.method).toBe('PUT')
        actions.push(options.body.action)
        return { operation: 'op' }
    },
    waitForLxdOperation: async (operation: string) => {
        expect(operation).toBe('op')
        if (confirm) state = actions.at(-1) === 'freeze' ? 'Frozen' : 'Running'
    },
}))

const { default: vmAction } = await import('../../src/handlers/vms/action.ts')
const app = Fastify()
app.post('/vm/:id/:action', vmAction)
afterAll(async () => { await app.close() })
beforeEach(() => {
    state = 'Running'
    owner = 'owner'
    host = 'inspur'
    deletion = marker = false
    confirm = true
    actions.length = cache.length = forwarded.length = 0
})
const request = (action: string, id = 'manager') => app.inject({ method: 'POST', url: '/vm/example/' + action, headers: { id } })

test('pause and resume confirm LXD state, cache it, and tolerate repeats', async () => {
    for (const action of ['pause', 'pause', 'resume', 'resume']) expect((await request(action)).statusCode).toBe(200)
    expect(actions).toEqual(['freeze', 'unfreeze'])
    expect(cache).toEqual(['frozen', 'frozen', 'running', 'running'])
    expect(forwarded).toEqual([])
})

test('management permission, deletion markers and anonymous ownership guard pause', async () => {
    expect((await request('pause', 'viewer')).statusCode).toBe(403)
    deletion = true
    expect((await request('pause')).statusCode).toBe(409)
    deletion = false
    marker = true
    expect((await request('resume')).statusCode).toBe(409)
    marker = false
    owner = 'Anonymous'
    expect((await request('pause')).statusCode).toBe(409)
    expect(actions).toEqual([])
    expect(cache).toEqual([])
})

test('resume never boots a stopped VM and unconfirmed transitions leave cache unchanged', async () => {
    state = 'Stopped'
    expect((await request('resume')).statusCode).toBe(409)
    state = 'Running'
    confirm = false
    expect((await request('pause')).statusCode).toBe(503)
    expect(actions).toEqual(['freeze'])
    expect(cache).toEqual([])
})

test('remote actions use the assigned host', async () => {
    host = 'ovhcloud'
    for (const action of ['pause', 'resume']) expect((await request(action)).statusCode).toBe(200)
    expect(forwarded).toEqual(['/vms/internal/example/pause', '/vms/internal/example/resume'])
    expect(actions).toEqual([])
})
