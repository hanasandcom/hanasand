import { expect, mock, test } from 'bun:test'

let authenticatedId: string | undefined = 'verified-user'
let queryValues: unknown[] = []
mock.module('#utils/auth/tokenWrapper.ts', () => ({
    default: async () => ({ valid: Boolean(authenticatedId), id: authenticatedId, authenticatedId }),
}))
mock.module('#db', () => ({
    default: async (_sql: string, values: unknown[]) => {
        queryValues = values
        return { rows: [{ id: 'verified-user', name: 'Ari', username: 'ari', organization_id: 'org-1', organization_name: 'Hanasand', role: 'admin' }] }
    },
}))

const getAiContext = (await import('../../src/handlers/aiContext.ts')).default

test('AI context uses authenticated account and membership data, not request claims', async () => {
    let body: unknown
    const reply = {
        header() { return this },
        status() { return this },
        send(value: unknown) { body = value; return value },
    }
    await getAiContext({ body: { id: 'attacker', role: 'owner' }, headers: { id: 'attacker' } } as never, reply as never)
    expect(queryValues).toEqual(['verified-user'])
    expect(body).toEqual({
        identity: { id: 'verified-user', name: 'Ari', username: 'ari' },
        organizations: [{ id: 'org-1', name: 'Hanasand', role: 'admin' }],
    })
})

test('AI context rejects logged-out requests', async () => {
    authenticatedId = undefined
    let statusCode = 0
    const reply = {
        header() { return this },
        status(code: number) { statusCode = code; return this },
        send() { return this },
    }
    await getAiContext({} as never, reply as never)
    expect(statusCode).toBe(401)
    authenticatedId = 'verified-user'
})
