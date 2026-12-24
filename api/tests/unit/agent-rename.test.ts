import { afterAll, beforeEach, expect, mock, test } from 'bun:test'
import type { FastifyReply, FastifyRequest } from 'fastify'

const queries: string[] = []
const events: unknown[] = []
let readOnly = false
let allowed = true
let collision = false
async function query(sql: string, params: string[]) {
    queries.push(sql)
    if (sql.includes('UPDATE vms SET')) {
        if (collision) throw Object.assign(new Error('Duplicate'), { code: '23505' })
        return { rows: params[2] === 'manager' && allowed ? [{ name: 'stable' }] : [] }
    }
    if (params[0] === 'missing') return { rows: [] }
    const row = { name: 'stable', previous: 'old-label', organization_id: 'org', manageable: params[1] === 'manager' && allowed }
    return { rows: params[0] === 'ambiguous' ? [row, row] : [row] }
}
mock.module('#utils/recovery.ts', () => ({ recoveryReadOnly: () => readOnly }))
mock.module('#db', () => ({ default: query, withTransaction: (work: (run: typeof query) => unknown) => work(query) }))
mock.module('#utils/systemEvent.ts', () => ({
    recordSystemEvent: async (_: unknown, event: unknown) => { events.push(event) },
}))
mock.module('#constants', () => ({ default: {} }))
const { renameAgentVm, resolveAgentVmName } = await import('../../src/utils/vms/agentRename.ts')
afterAll(() => { mock.restore() })
beforeEach(() => {
    queries.length = events.length = 0
    readOnly = false
    allowed = true
    collision = false
})

async function rename(actor: string, target: string, name: unknown) {
    let status = 200
    let response: unknown
    const reply = {
        status(code: number) { status = code; return this },
        send(value: unknown) { response = value },
    }
    await renameAgentVm({} as FastifyRequest, reply as unknown as FastifyReply, actor, target, name)
    return { status, response }
}

test('rename only changes the display name and rechecks the actor in the update', async () => {
    const result = await rename('manager', 'old-label', 'new-label')
    expect(result.status).toBe(200)
    expect(result.response).toMatchObject({
        vm: { id: 'stable', name: 'new-label', type: 'vm' }, previousName: 'old-label', sshUser: 'stable',
    })
    expect(queries[0]).toContain('vm_user_can_manage(name, $2)')
    expect(queries[1]).toContain('SET display_name = NULLIF($2, name)')
    expect(queries[1]).toContain('vm_user_can_manage(name, $3)')
    expect(events[0]).toMatchObject({ actionType: 'vm.rename', actorId: 'manager', targetId: 'stable', organizationId: 'org' })
})

test('unauthorized, deleted or ambiguous targets cannot be renamed', async () => {
    expect((await rename('viewer', 'stable', 'new')).status).toBe(403)
    expect((await rename('manager', 'missing', 'new')).status).toBe(403)
    expect((await rename('manager', 'ambiguous', 'new')).status).toBe(403)
    allowed = false
    expect((await rename('manager', 'stable', 'new')).status).toBe(403)
    expect(queries.some(q => q.includes('UPDATE vms SET'))).toBe(false)
    expect(events).toHaveLength(0)
})

test('invalid and reserved names fail before querying, collisions return conflict', async () => {
    for (const name of ['', 'two words', 'a/b', 'warmv-abcdef', 'a'.repeat(64), null, {}]) {
        expect((await rename('manager', 'stable', name)).status).toBe(400)
    }
    expect(queries).toHaveLength(0)
    collision = true
    expect((await rename('manager', 'stable', 'used')).status).toBe(409)
    expect(events).toHaveLength(0)
})

test('alias lookup returns the stable id and refuses invalid or ambiguous names', async () => {
    expect(await resolveAgentVmName('../test')).toBeNull()
    expect(queries).toHaveLength(0)
    expect(await resolveAgentVmName('old-label')).toBe('stable')
    expect(queries[0]).toContain('LOWER(display_name)')
    expect(await resolveAgentVmName('ambiguous')).toBeNull()
    expect(await resolveAgentVmName('missing')).toBeNull()
})

test('renaming pauses during recovery', async () => {
    readOnly = true
    expect((await rename('manager', 'stable', 'new')).status).toBe(503)
    expect(queries).toHaveLength(0)
})
