import { test, expect, mock } from 'bun:test'
import type { FastifyRequest, FastifyReply } from 'fastify'
let allowed = false
let recent = false
let active = false
let enabled = true
let starts = 0
mock.module('#db', () => ({ default: async (sql: string) => {
    if (sql.includes('UPDATE vms')) {
        recent = true
        return { rowCount: 1 }
    }
    return { rows: enabled ? [{ name: 'demo', recent }] : [] }
} }))
mock.module('#constants', () => ({ default: { vm_host_id: 'inspur' } }))
mock.module('#utils/auth/vmPortRouteToken.ts', () => ({ default: () => allowed }))
mock.module('#utils/vms/lifecycleLock.ts', () => ({ vmLifecycleLock: async (_: string, work: () => Promise<void>) => work() }))
mock.module('#utils/vms/lxd.ts', () => ({
    canUseLocalLxd: async () => true,
    getLocalLxdInstance: async () => ({ status: active ? 'Running' : 'Stopped' }),
    startExistingVm: async () => { starts++ },
}))
const { wakeWebsite } = await import('../../src/handlers/vms/wakeWebsite.ts')
const req = { body: { route: '3', hostname: 'demo.hanasand.com' } } as FastifyRequest
const reply = { code: (status: number) => ({ send: () => status }) } as unknown as FastifyReply
test('only authenticated enabled routes can start an instance and refreshes share one start', async () => {
    expect(await wakeWebsite(req, reply)).toBe(404)
    allowed = true
    enabled = false
    expect(await wakeWebsite(req, reply)).toBe(404)
    enabled = true
    active = true
    expect(await wakeWebsite(req, reply)).toEqual({ state: 'unavailable' })
    expect(starts).toBe(0)
    active = false
    expect(await wakeWebsite(req, reply)).toEqual({ state: 'starting' })
    expect(await wakeWebsite(req, reply)).toEqual({ state: 'starting' })
    active = true
    expect(await wakeWebsite(req, reply)).toEqual({ state: 'connecting' })
    expect(starts).toBe(1)
})
