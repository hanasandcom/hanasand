import { expect, mock, test } from 'bun:test'
import { readFile } from 'node:fs/promises'
import Fastify from 'fastify'

const queries: Array<{ sql: string, params: unknown[] }> = []
let organizationId: string | null = null
let organizationMember = true
let viewerAdmin = false
let inventory: Record<string, unknown>[] = []

mock.module('#utils/vms/access.ts', () => ({
    vmViewer: async () => ({ id: 'cashflow-member', admin: viewerAdmin }),
    requireVmAccess: async () => ({ id: 'cashflow-member', admin: viewerAdmin, name: 'cashflow-vm' }),
}))
mock.module('#utils/contentOrganization.ts', () => ({
    requestedContentOrganization: () => organizationId,
    contentOrganizationAccess: async (requested: string) => organizationMember && requested === organizationId,
}))
mock.module('#utils/vms/status.ts', () => ({ withLiveVmStatus: async (vm: unknown) => vm, withLiveVmStatuses: async (vms: unknown[]) => vms }))
mock.module('#utils/vms/shareManagement.ts', () => ({ withShareManagement: async (vms: unknown[]) => vms }))
mock.module('#utils/loadSQL.ts', () => ({ loadSQL: async (filename: string) => filename }))
mock.module('#db', () => ({ default: async (sql: string, params: unknown[] = []) => {
    queries.push({ sql, params })
    return { rows: sql === 'getVmByIdInOrganization.sql' ? [{ name: 'cashflow-vm', organization_id: 'cashflow' }] : inventory }
} }))

const { default: getVM } = await import('../../src/handlers/vms/get.ts')
const { default: getAccessibleVMs } = await import('../../src/handlers/vms/getAccessibleVMs.ts')

const app = Fastify()
app.get('/vms/:user', getVM)
app.get('/vms/access/:user', getAccessibleVMs)
app.get('/vm/:id', getVM)

test('VM inventory in an organization workspace returns only that organization’s VMs', async () => {
    organizationId = 'cashflow'
    organizationMember = true
    queries.length = 0

    const response = await app.inject('/vms/cashflow-member')

    expect(response.statusCode).toBe(200)
    expect(response.headers['cache-control']).toBe('private, no-store')
    expect(queries).toHaveLength(1)
    expect(queries[0]?.sql).toBe('getVmsByOrganization.sql')
    expect(queries[0]?.params).toEqual(['cashflow', 'cashflow-member'])
})

test('VM inventory rejects an organization workspace the viewer cannot access', async () => {
    organizationId = 'cashflow'
    organizationMember = false
    queries.length = 0

    const response = await app.inject('/vms/cashflow-member')

    expect(response.statusCode).toBe(403)
    expect(queries).toHaveLength(0)
})

test('personal VM inventory limits results to VMs accessible to the user', async () => {
    organizationId = null
    organizationMember = true
    queries.length = 0

    const response = await app.inject('/vms/cashflow-member')

    expect(response.statusCode).toBe(200)
    expect(response.headers['cache-control']).toBe('private, no-store')
    expect(queries).toHaveLength(1)
    expect(queries[0]?.sql).toBe('getVmsByUser.sql')
    expect(queries[0]?.params).toEqual(['cashflow-member', 'cashflow-member'])
})

test('personal VM inventory query excludes organization-owned VMs', async () => {
    const query = await readFile(new URL('../../src/queries/getVmsByUser.sql', import.meta.url), 'utf8')

    expect(query).toMatch(/WHERE\s+v\.organization_id\s+IS NULL\s+AND\s+vm_user_has_access\(v\.name,\s*\$1\)/)
})

test('personal accessible-VM endpoint excludes organization-owned VMs', async () => {
    organizationId = null
    queries.length = 0

    const response = await app.inject('/vms/access/cashflow-member')

    expect(response.statusCode).toBe(200)
    expect(response.headers['cache-control']).toBe('private, no-store')
    expect(queries).toHaveLength(1)
    expect(queries[0]?.sql.replace(/\s+/g, ' ')).toContain('WHERE organization_id IS NULL AND vm_user_has_access(name, $1)')
    expect(queries[0]?.params).toEqual(['cashflow-member', 'cashflow-member'])
})

test('VM detail lookup in an organization workspace includes the selected organization', async () => {
    organizationId = 'cashflow'
    organizationMember = true
    queries.length = 0

    const response = await app.inject('/vm/cashflow-vm')

    expect(response.statusCode).toBe(200)
    expect(queries).toHaveLength(1)
    expect(queries[0]?.sql).toBe('getVmByIdInOrganization.sql')
    expect(queries[0]?.params).toEqual(['cashflow-vm', 'cashflow', 'cashflow-member'])
})

test('VM detail exposes delete permission only for administrators', async () => {
    organizationId = 'cashflow'
    organizationMember = true
    viewerAdmin = false
    const member = await app.inject('/vm/cashflow-vm')
    expect(member.statusCode).toBe(200)
    expect(member.json()[0]?.can_delete).toBe(false)

    viewerAdmin = true
    try {
        const administrator = await app.inject('/vm/cashflow-vm')
        expect(administrator.statusCode).toBe(200)
        expect(administrator.json()[0]?.can_delete).toBe(true)
    } finally {
        viewerAdmin = false
    }
})

test('inventory separates VM rename permission from admin power access and blocks scheduled VMs', async () => {
    inventory = [
        { name: 'owned', can_rename: true }, { name: 'readonly', can_rename: false },
        { name: 'scheduled', can_rename: true, delete_after: 'tomorrow' },
    ]
    try {
        for (const org of [null, 'cashflow']) {
            organizationId = org
            for (const path of ['/vms/cashflow-member', '/vms/access/cashflow-member']) {
                for (const admin of [false, true]) {
                    viewerAdmin = admin
                    const rows = (await app.inject(path)).json()
                    expect(rows[0]).toMatchObject({ can_manage: true, can_rename: true })
                    expect(rows[1]).toMatchObject({ can_manage: admin, can_rename: false })
                    expect(rows[2]).toMatchObject({ can_manage: false, can_rename: false })
                }
            }
        }
        organizationId = null
        await app.inject('/vms/another-user')
        expect(queries.at(-1)?.params).toEqual(['another-user', 'cashflow-member'])
    } finally {
        inventory = []
        viewerAdmin = false
    }
})

test('console identity keeps workspace scoping and omits unrelated VM details', async () => {
    organizationId = 'cashflow'
    queries.length = 0
    const scoped = await app.inject('/vm/cashflow-vm?view=identity')
    expect(scoped.statusCode).toBe(200)
    expect(queries[0]).toEqual({ sql: 'getVmByIdInOrganization.sql', params: ['cashflow-vm', 'cashflow', 'cashflow-member'] })
    expect(scoped.json()).toEqual([{ name: 'cashflow-vm', organization_id: 'cashflow' }])
    organizationId = null
    inventory = []
    expect((await app.inject('/vm/cashflow-vm?view=identity')).statusCode).toBe(404)
    inventory = [{ name: 'personal', organization_id: null, owner: 'private', status: 'Running' }]
    const personal = await app.inject('/vm/personal?view=identity')
    expect(personal.json()).toEqual([{ name: 'personal', organization_id: null }])
    inventory = []
})
