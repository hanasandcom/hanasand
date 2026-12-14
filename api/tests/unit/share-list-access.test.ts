import { test, expect, mock } from 'bun:test'
import Fastify from 'fastify'

const queries: Array<{ sql: string, params: unknown[] }> = []
mock.module('../../src/utils/auth/session.ts', () => ({ validateSession: async ({ id, token }: { id: string, token: string }) => token === `token-${id}` ? { user: { id } } : null }))
const query = async (sql: string, params: unknown[] = []) => { queries.push({ sql, params }); return { rows: [] } }
mock.module('../../src/utils/db.ts', () => ({
    default: query,
    identityQueryOnce: query,
    isTransientDatabaseError: () => false,
    withReadDatabase: async (work: () => Promise<unknown>) => work(),
    withTransaction: async () => { throw new Error('Unexpected transaction in share listing test') },
}))
const { getUserShares } = await import('../../src/handlers/share.ts')

test('members can list only their own shares; anonymous and cross-user requests are denied', async () => {
    const app = Fastify()
    app.get('/share/user/:id', getUserShares)
    try {
        for (const id of ['member-a', 'member-b']) {
            const headers = { id, authorization: `Bearer token-${id}` }
            expect((await app.inject({ url: `/share/user/${id}`, headers })).statusCode).toBe(200)
            expect(queries.at(-1)?.params).toEqual([id, null])
            expect(queries.at(-1)?.sql.replace(/\s+/g, ' ').trim()).toContain('WHERE (($2::text IS NULL AND organization_id IS NULL AND owner = $1) OR organization_id = $2) AND COALESCE(parent, \'\') = \'\'')
            const before = queries.length
            expect((await app.inject({ url: '/share/user/another-user', headers })).statusCode).toBe(401)
            expect((await app.inject({ url: '/share/user/another-organization', headers })).statusCode).toBe(401)
            expect(queries.length).toBe(before)
        }
        const before = queries.length
        expect((await app.inject({ url: '/share/user/member-a' })).statusCode).toBe(401)
        expect((await app.inject({ url: '/share/user/member-a', headers: { id: 'member-a', authorization: 'Bearer invalid' } })).statusCode).toBe(401)
        expect(queries.length).toBe(before)
    } finally { await app.close() }
})
