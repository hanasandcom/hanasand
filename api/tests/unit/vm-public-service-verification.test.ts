import { afterAll, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'

let authorized = true
mock.module('#constants', () => ({ default: { vm_host_id: 'test' } }))
let alias = 'demo-site'
let unavailable = false
const calls: unknown[][] = []
mock.module('#utils/vms/access.ts', () => ({
    hasVmAccess: async () => authorized,
    requireVmAccess: async (_req: unknown, res: { code: (n: number) => { send: () => void } }, name: string,
        _allowDeleted: boolean, manage: boolean) => {
        expect(manage).toBe(true)
        if (authorized) return { name }
        res.code(403).send()
    },
}))
mock.module('#db', () => ({
    withTransaction: async () => undefined,
    default: async (query: string, args: unknown[]) => {
        expect(query).toContain('p.route_type=\'http\'')
        expect(query).toContain('p.vm_name=$1')
        expect(query).toContain('NOT EXISTS')
        return { rows: args[0] === 'app' && args[1] === '11' ? [{ name: alias }] : [] }
    },
}))
mock.module('#utils/publicMonitoringRequest.ts', () => ({
    publicMonitoringRequest: async (...args: unknown[]) => {
        calls.push(args)
        if (unavailable) throw Error('internal error detail')
        return { status: 302, location: 'private', body: 'private' }
    },
}))
const { default: verify } = await import('../../src/handlers/vms/verifyPublicService.ts')
const app = Fastify()
app.post('/vm/:id/public-services/:routeId/verify', verify)
afterAll(async () => { await app.close(); mock.restore() })

function check(name = 'app', id = '11') {
    return app.inject({ method: 'POST', url: '/vm/' + name + '/public-services/' + id + '/verify',
        payload: { hostname: 'ignored.example', url: 'ignored.example/path' } })
}

test('checks only an authorized saved public hostname and never returns body or redirects', async () => {
    const result = await check()
    expect(result.statusCode).toBe(200)
    expect(result.json()).toEqual({ hostname: 'demo-site.hanasand.com', status: 302, checkedAt: expect.any(String) })
    expect(calls).toEqual([['https://demo-site.hanasand.com/', { followRedirects: false, readBody: false, timeoutMs: 7000 }]])
})
test('rejects wrong VM, unknown route, reserved names and unauthorized requests before monitoring', async () => {
    calls.length = 0
    expect((await check('other')).statusCode).toBe(404)
    expect((await check('app', '12')).statusCode).toBe(404)
    expect((await check('app', 'x')).statusCode).toBe(400)
    for (alias of ['api', 'bad.name', '80-site']) expect((await check()).statusCode).toBe(404)
    alias = 'demo-site'
    authorized = false
    expect((await check()).statusCode).toBe(403)
    authorized = true
    expect(calls).toHaveLength(0)
})
test('does not leak transport errors', async () => {
    unavailable = true
    const result = await check()
    expect(result.statusCode).toBe(502)
    expect(result.body).not.toContain('internal error detail')
})
