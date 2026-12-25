import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'

const events: unknown[] = []
const transaction: Array<{ sql: string, params: unknown[] }> = []
let organization: string | null
let moveBeforeLock: boolean
let revokeBeforeWrite: boolean
let deleted: boolean
let duplicate: boolean

mock.module('#constants', () => ({ default: {} }))
mock.module('#utils/auth/tokenWrapper.ts', () => ({
    default: async (req: { headers: { id?: string } }) => ({ valid: !!req.headers.id, id: req.headers.id }),
}))
mock.module('#utils/auth/organizationPageAccess.ts', () => ({
    default: async (req: { headers: { id?: string } }) => ({ valid: req.headers.id === 'admin' }),
}))
mock.module('#utils/recovery.ts', () => ({ recoveryReadOnly: () => false }))
mock.module('#utils/systemEvent.ts', () => ({
    recordSystemEvent: async (_: unknown, event: unknown) => { events.push(event) },
}))
async function query(sql: string, params: unknown[]) {
    transaction.push({ sql, params })
    if (sql.includes('FOR UPDATE')) {
        if (moveBeforeLock || params[0] !== 'Stable' || params[2] !== organization) return { rows: [] }
        return { rows: [{ name: 'Stable', previous: 'before', organization_id: organization, manageable: params[1] === 'owner' }] }
    }
    if (duplicate) throw Object.assign(new Error('Duplicate'), { code: '23505' })
    return { rows: revokeBeforeWrite ? [] : [{ name: 'Stable' }] }
}
mock.module('#db', () => ({
    default: async (sql: string, params: unknown[]) => {
        if (sql.includes('content_organization_access')) return { rows: [{ allowed: true }] }
        if (sql.includes('vm_user_can_manage')) return { rows: [{ allowed: params[1] === 'owner' }] }
        if (sql.includes('FROM vms WHERE LOWER(name)')) {
            return { rows: [{ name: 'Stable', organization_id: organization, deleted_at: deleted }] }
        }
        throw new Error('Unexpected database read')
    },
    withTransaction: (work: (run: typeof query) => unknown) => work(query),
}))

const { default: putDisplayName } = await import('../../src/handlers/vms/putDisplayName.ts')
const app = Fastify()
app.put('/vm/:id/display-name', putDisplayName)
afterAll(async () => { await app.close(); mock.restore() })
beforeEach(() => {
    events.length = transaction.length = 0
    organization = null
    moveBeforeLock = revokeBeforeWrite = deleted = duplicate = false
})
const rename = (id: string, workspace = '', displayName = 'after') => app.inject({
    method: 'PUT', url: '/vm/stable/display-name', headers: { id, 'x-organization-id': workspace },
    payload: { displayName, actorId: 'owner', organizationId: 'spoofed', name: 'other' },
})

test('uses the canonical ID, signed-in viewer and selected workspace throughout the transaction and audit', async () => {
    organization = 'org'
    const result = await rename('owner', 'org')
    expect(result.statusCode).toBe(200)
    expect(result.json().vm).toEqual({ id: 'Stable', name: 'after', type: 'vm' })
    expect(transaction[0].params).toEqual(['Stable', 'owner', 'org'])
    expect(transaction[0].sql).toContain('WHERE name = $1 AND organization_id IS NOT DISTINCT FROM $3')
    expect(transaction[0].sql).not.toContain('LOWER(display_name)')
    expect(transaction[1].params).toEqual(['Stable', 'after', 'owner', 'org'])
    expect(transaction[1].sql).toContain('vm_user_can_manage(name, $3) AND organization_id IS NOT DISTINCT FROM $4')
    expect(events[0]).toMatchObject({
        actionType: 'vm.rename', actorId: 'owner', organizationId: 'org', targetId: 'Stable',
        context: { previous: 'before', newName: 'after', execution: 'vm_api' },
    })
})

test('personal workspace uses null organization and never accepts an actor from the body', async () => {
    expect((await rename('')).statusCode).toBe(401)
    expect((await rename('viewer')).statusCode).toBe(404)
    expect((await rename('owner', 'org')).statusCode).toBe(404)
    expect(transaction).toHaveLength(0)
    expect((await rename('admin')).statusCode).toBe(403)
    expect(transaction).toHaveLength(1)
    expect((await rename('owner')).statusCode).toBe(200)
    expect(transaction.at(-1)?.params).toEqual(['Stable', 'after', 'owner', null])
})

test('cross-workspace moves and permission revocation fail closed without recording success', async () => {
    organization = 'org'
    expect((await rename('owner')).statusCode).toBe(404)
    moveBeforeLock = true
    expect((await rename('owner', 'org')).statusCode).toBe(403)
    expect(transaction).toHaveLength(1)
    moveBeforeLock = false
    revokeBeforeWrite = true
    expect((await rename('owner', 'org')).statusCode).toBe(403)
    expect(events).toHaveLength(0)
})

test('invalid names, deleted VMs and duplicate names return actionable errors', async () => {
    expect((await rename('owner', '', '../other')).statusCode).toBe(400)
    deleted = true
    expect((await rename('owner')).statusCode).toBe(409)
    expect(transaction).toHaveLength(0)
    deleted = false
    duplicate = true
    const result = await rename('owner')
    expect(result.statusCode).toBe(409)
    expect(result.json().error).toBe('VM name already in use.')
    expect(events).toHaveLength(0)
})
