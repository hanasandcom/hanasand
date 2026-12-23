import { mock, expect, test } from 'bun:test'
import Fastify from 'fastify'

let allowed = false
let impersonating = false
const writes: string[] = []
mock.module('#utils/auth/tokenWrapper.ts', () => ({ default: async () => ({ valid: true, id: 'manager', impersonating }) }))
mock.module('#utils/auth/organizationPageAccess.ts', () => ({ default: async () => ({ valid: allowed }) }))
const transaction = (work: (query: (sql: string) => Promise<unknown>) => Promise<unknown>) =>
    work(async sql => {
        if (sql.includes('SELECT email')) return { rowCount: 1, rows: [{ email: 'old@example.org' }] }
        writes.push(sql)
    })
mock.module('#db', () => ({ withTransaction: transaction, withIdentityTransaction: transaction }))
const { default: editUser } = await import('../src/handlers/user/editUser.ts')
const app = Fastify()
app.put('/user/:id/details', editUser)
const save = (email?: string) => app.inject({ method: 'PUT', url: '/user/sample/details', payload: { name: 'Example', email } })

test('only a real editor can change account details, and changing email invalidates recovery codes and verification', async () => {
    expect((await save()).statusCode).toBe(403)
    allowed = true
    impersonating = true
    expect((await save()).statusCode).toBe(403)
    impersonating = false
    expect((await save('invalid')).statusCode).toBe(400)
    expect(writes).toHaveLength(0)
    expect((await save()).statusCode).toBe(200)
    expect(writes).toHaveLength(1)
    expect(writes[0]).not.toContain('email')
    const result = await save('new@example.org')
    expect(result.json()).toEqual({ ok: true })
    expect(writes[1]).toContain('password_reset_codes')
    expect(writes[2]).toContain('email_verified_at = NULL')
    await app.close()
})
