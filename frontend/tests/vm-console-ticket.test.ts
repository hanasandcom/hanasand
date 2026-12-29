import { afterEach, expect, mock, test } from 'bun:test'
import { createHash } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { asFetch } from './helpers/fetch'

const originalFetch = globalThis.fetch
const originalSecret = process.env.VM_API_TOKEN
let signedIn = true
let organization: string | undefined = 'team'
mock.module('@/utils/proxy/requireApiSession', () => ({
    default: async () => signedIn
        ? { identity: { id: 'user', token: 'checked-session', canEditInternalPages: false } }
        : { response: NextResponse.json({}, { status: 401 }) },
}))
mock.module('@/utils/organizations/serverWorkspace', () => ({ activeOrganizationId: async () => organization }))
const { GET } = await import('../src/app/api/vm-console-ticket/[name]/route')

afterEach(() => {
    globalThis.fetch = originalFetch
    if (originalSecret === undefined) delete process.env.VM_API_TOKEN
    else process.env.VM_API_TOKEN = originalSecret
    signedIn = true
    organization = 'team'
})

function request(name = 'cashflow') {
    const req = new NextRequest('https://hanasand.com/api/vm-console-ticket/cashflow', {
        headers: { id: 'spoof', 'x-organization-id': 'other', 'x-hanasand-server-session-assertion': 'spoof', DPoP: 'original-proof' },
    })
    return GET(req, { params: Promise.resolve({ name }) })
}

test('the VM lookup uses the verified session and issues fresh, session-bound tickets', async () => {
    process.env.VM_API_TOKEN = 'test-only-secret'
    let sent: Request | undefined
    globalThis.fetch = asFetch(async (url, init) => {
        sent = new Request(url, init)
        return Response.json([{ name: 'Cashflow', organization_id: 'team' }])
    })
    const first = await request()
    expect(first.status).toBe(200)
    expect(first.headers.get('cache-control')).toBe('no-store')
    expect(sent?.url).toEndWith('/vm/cashflow?view=identity')
    expect(sent?.redirect).toBe('error')
    expect(sent?.headers.get('id')).toBe('user')
    expect(sent?.headers.get('authorization')).toBe('Bearer checked-session')
    expect(sent?.headers.get('x-organization-id')).toBe('team')
    expect(sent?.headers.get('x-hanasand-server-session-validated')).toBe('1')
    expect(sent?.headers.get('x-hanasand-server-session-assertion')).toBe('test-only-secret')
    expect(sent?.headers.get('x-hanasand-server-session-id')).toBe('user')
    expect(sent?.headers.get('x-hanasand-server-session-token')).toBe('checked-session')
    expect(sent?.headers.has('dpop')).toBe(false)
    const payload = (ticket: string) => JSON.parse(Buffer.from(ticket.split('.')[0], 'base64url').toString())
    const one = payload((await first.json()).ticket)
    const two = payload((await (await request()).json()).ticket)
    expect(one).toMatchObject({ vm: 'cashflow', organizationId: 'team', userId: 'user',
        sessionHash: createHash('sha256').update('checked-session').digest('hex') })
    expect(one.nonce).not.toBe(two.nonce)
})

test('access and workspace boundaries fail closed and upstream outages are distinct', async () => {
    process.env.VM_API_TOKEN = 'test-only-secret'
    let calls = 0
    let status = 200
    let row = { name: 'cashflow', organization_id: 'other' }
    globalThis.fetch = asFetch(async () => {
        calls++
        return Response.json([row], { status })
    })
    signedIn = false
    expect((await request()).status).toBe(401)
    signedIn = true
    expect((await request('../wrong')).status).toBe(404)
    expect(calls).toBe(0)
    expect((await request()).status).toBe(404)
    row = { name: 'wrong', organization_id: 'team' }
    expect((await request()).status).toBe(404)
    organization = undefined
    row.name = 'cashflow'
    expect((await request()).status).toBe(404)
    for (const [upstream, expected] of [[401, 401], [403, 404], [404, 404], [500, 503]]) {
        status = upstream
        const response = await request()
        expect(response.status).toBe(expected)
        expect(await response.json()).not.toHaveProperty('ticket')
    }
})
