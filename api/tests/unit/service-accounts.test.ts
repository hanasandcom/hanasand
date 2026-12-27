import { beforeEach, expect, mock, test } from 'bun:test'
let authenticated = true
let administrator = true
let writes: string[] = []
let values: unknown[][] = []
let identityTransactions = 0
let found = true
let revokedUsers: string[] = []
let auditFails = false
const query = async (sql: string, params: unknown[] = []) => { writes.push(sql); values.push(params); return { rows: found ? [{ id: 'svc_fixture', name: params[1] ?? 'Existing monitor', description: params[2] ?? 'Existing description' }] : [] } }
mock.module('#db', () => ({ default: query, identityQueryOnce: query,
    withTransaction: async (work: any) => work(query),
    withIdentityTransaction: async (work: any) => { identityTransactions++; return work(query) } }))
mock.module('#utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: authenticated, id: 'actor' }) }))
mock.module('#utils/auth/organizationPageAccess.ts', () => ({ default: async () => ({ valid: administrator }) }))
mock.module('#utils/auth/apiKeys.ts', () => ({ createApiKey: async (input: any) => ({ apiKey: { ownerId: input.ownerId, scopes: input.scopes }, secret: 'once' }), listApiKeys: async () => [], rotateServiceAccountApiKey: async (ownerId: string, id: string) => ownerId === 'svc_fixture' && id === 'key_fixture' ? { secret: 'replacement-once' } : null }))
mock.module('#utils/auth/session.ts', () => ({ revokeAllTokens: async ({ userId }: { userId: string }) => { revokedUsers.push(userId); return 1 } }))
mock.module('#utils/systemEvent.ts', () => ({ recordSystemEvent: async () => { if (auditFails) throw new Error('audit store unavailable') } }))
const { getServiceAccounts, postServiceAccount, patchServiceAccount, deleteServiceAccount, rotateServiceAccountKey } = await import('../../src/handlers/serviceAccounts.ts')
const reply = () => ({ statusCode: 200, body: null as any, header() { return this }, status(value: number) { this.statusCode = value; return this }, send(value: any) { this.body = value; return this } })
const body = { name: 'Health monitor', scopes: [{ method: 'GET', route: '/api/service-accounts/self' }] }
beforeEach(() => { authenticated = true; administrator = true; writes = []; values = []; identityTransactions = 0; found = true; revokedUsers = []; auditFails = false })
test('creation rejects signed-out and non-administrative users without writes', async () => {
    for (const [auth, admin, status] of [[false, true, 401], [true, false, 403]]) {
        authenticated = Boolean(auth); administrator = Boolean(admin)
        const res = reply(); await postServiceAccount({ body } as any, res as any)
        expect(res.statusCode).toBe(status); expect(writes).toHaveLength(0)
    }
})
test('creation cannot accept a wildcard or arbitrary admin endpoint', async () => {
    const res = reply(); await postServiceAccount({ body: { ...body, scopes: [{ method: 'POST', route: '/api/role' }] } } as any, res as any)
    expect(res.statusCode).toBe(400); expect(writes).toHaveLength(0)
})
test('creation uses a separate service identity and returns the secret once', async () => {
    const res = reply(); await postServiceAccount({ body } as any, res as any)
    expect(res.statusCode).toBe(201); expect(res.body.apiKey.ownerId.startsWith('svc_')).toBe(true)
    expect(identityTransactions).toBe(1)
    expect(writes[0]).toContain('\'service\''); expect(res.body.secret).toBe('once')
    expect(writes.some(sql => sql.includes('user_roles'))).toBe(false)
})
test('creation hides authentication check from selected endpoints and adds it by default', async () => {
    const res = reply(); await postServiceAccount({ body: { ...body, scopes: [{ method: 'GET', route: '/api/db' }] } } as any, res as any)
    expect(res.statusCode).toBe(201)
    expect(res.body.apiKey.scopes.map((scope: any) => scope.route)).toEqual(['/api/service-accounts/self', '/api/db'])
})
test('an audit-store outage does not report a committed account creation as failed', async () => {
    auditFails = true
    const res = reply(); await postServiceAccount({ body, log: { error() {} } } as any, res as any)
    expect(res.statusCode).toBe(201)
    expect(res.body.secret).toBe('once')
})
test('key rotation requires an administrator and returns one replacement value', async () => {
    administrator = false
    const denied = reply(); await rotateServiceAccountKey({ params: { id: 'svc_fixture', keyId: 'key_fixture' } } as any, denied as any)
    expect(denied.statusCode).toBe(403)
    administrator = true
    const res = reply(); await rotateServiceAccountKey({ params: { id: 'svc_fixture', keyId: 'key_fixture' } } as any, res as any)
    expect(res.statusCode).toBe(200)
    expect(res.body.secret).toBe('replacement-once')
})
test('deletion revokes all credentials and retains audit identity', async () => {
    const res = reply(); await deleteServiceAccount({ params: { id: 'svc_fixture' } } as any, res as any)
    expect(res.statusCode).toBe(200)
    expect(identityTransactions).toBe(1)
    expect(writes.some(sql => sql.includes('active = FALSE'))).toBe(true)
    expect(writes.some(sql => sql.includes('enabled = FALSE'))).toBe(true)
    expect(writes.some(sql => sql.includes('COALESCE(deletion_scheduled_at, NOW() + INTERVAL \'30 days\')')
        && sql.includes('account_type = \'service\''))).toBe(true)
    expect(revokedUsers).toEqual(['svc_fixture'])
    expect(writes.some(sql => sql.startsWith('DELETE'))).toBe(false)
})
test('creation persists an optional description and rejects invalid descriptions', async () => {
    for (const description of [null, 123, {}, 'a'.repeat(2001)]) {
        const res = reply(); await postServiceAccount({ body: { ...body, description } } as any, res as any)
        expect(res.statusCode).toBe(400); expect(writes).toHaveLength(0)
    }
    const res = reply(); await postServiceAccount({ body: { ...body, description: '  Database monitoring\nRead-only checks.  ' } } as any, res as any)
    expect(res.statusCode).toBe(201)
    expect(writes[0]).toContain('service_description')
    expect(values[0][3]).toBe('Database monitoring\nRead-only checks.')
})
test('listing includes saved descriptions', async () => {
    const res = reply(); await getServiceAccounts({} as any, res as any)
    expect(writes[0]).toContain('service_description AS description')
    expect(res.body.accounts[0].description).toBe('Existing description')
    expect(res.body.endpoints.some((endpoint: any) => endpoint.route === '/api/service-accounts/self')).toBe(false)
})
test('name and description edits require a system administrator', async () => {
    for (const [auth, admin, status] of [[false, true, 401], [true, false, 403]]) {
        authenticated = Boolean(auth); administrator = Boolean(admin)
        const res = reply(); await patchServiceAccount({ params: { id: 'svc_fixture' }, body: { name: 'Updated monitor', description: 'Update' } } as any, res as any)
        expect(res.statusCode).toBe(status); expect(writes).toHaveLength(0)
    }
})
test('description edits validate text, support clearing, and only affect active service accounts', async () => {
    for (const description of [undefined, null, 1, {}, 'a'.repeat(2001)]) {
        const res = reply(); await patchServiceAccount({ params: { id: 'svc_fixture' }, body: { description } } as any, res as any)
        expect(res.statusCode).toBe(400); expect(writes).toHaveLength(0)
    }
    for (const description of ['  Updated notes  ', '', 'a'.repeat(2000)]) {
        const res = reply(); await patchServiceAccount({ params: { id: 'svc_fixture' }, body: { description } } as any, res as any)
        expect(res.statusCode).toBe(200)
        expect(values.at(-1)).toEqual(['svc_fixture', null, description.trim()])
        expect(res.body).toEqual({ id: 'svc_fixture', name: 'Existing monitor', description: description.trim() })
        expect(writes.at(-1)).toContain('account_type = \'service\' AND active = TRUE')
    }
    found = false
    const res = reply(); await patchServiceAccount({ params: { id: 'user_or_missing' }, body: { description: 'No' } } as any, res as any)
    expect(res.statusCode).toBe(404)
})
test('renaming validates names and preserves credentials and omitted descriptions', async () => {
    for (const name of [null, 123, {}, '', '  ', 'a'.repeat(101)]) {
        const res = reply(); await patchServiceAccount({ params: { id: 'svc_fixture' }, body: { name, description: 'Update' } } as any, res as any)
        expect(res.statusCode).toBe(400); expect(writes).toHaveLength(0)
    }
    for (const name of ['  Renamed monitor  ', 'a'.repeat(100)]) {
        const res = reply(); await patchServiceAccount({ params: { id: 'svc_fixture' }, body: { name } } as any, res as any)
        expect(res.statusCode).toBe(200)
        expect(values.at(-1)).toEqual(['svc_fixture', name.trim(), null])
        expect(res.body).toEqual({ id: 'svc_fixture', name: name.trim(), description: 'Existing description' })
        expect(writes.at(-1)).toContain('service_description = COALESCE($3, service_description)')
    }
    const res = reply(); await patchServiceAccount({ params: { id: 'svc_fixture' }, body: { name: 'Combined edit', description: '' } } as any, res as any)
    expect(res.body).toEqual({ id: 'svc_fixture', name: 'Combined edit', description: '' })
    expect(values.at(-1)).toEqual(['svc_fixture', 'Combined edit', ''])
    expect(writes).toHaveLength(3)
    expect(writes.every(sql => sql.startsWith('UPDATE users SET name ='))).toBe(true)
    expect(writes.some(sql => /api_keys|password|tokens/.test(sql))).toBe(false)
    found = false
    const missing = reply(); await patchServiceAccount({ params: { id: 'user_or_missing' }, body: { name: 'No' } } as any, missing as any)
    expect(missing.statusCode).toBe(404)
})
