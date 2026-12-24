import { afterAll, expect, mock, test } from 'bun:test'
import Fastify from 'fastify'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = await mkdtemp(join(tmpdir(), 'prompt-test-'))
const before = [process.env.PROMPT_PORTAL_STATE_DIR, process.env.PROMPT_PORTAL_WORKER_TOKEN]
process.env.PROMPT_PORTAL_STATE_DIR = dir
process.env.PROMPT_PORTAL_WORKER_TOKEN = 'test-worker'
mock.module('#utils/thesisAccess.ts', () => ({
    thesisCredentials: (req: { headers: Record<string, string> }) => ({ id: req.headers.id, token: req.headers.authorization }),
    hanasandOrganizationSession: async (id: string, token: string) => {
        if (id === 'offline') throw new Error('offline')
        return token === 'Bearer test' ? { user: { id }, organizationMember: id !== 'guest' } : null
    },
}))
const app = Fastify()
await app.register((await import('../../src/handlers/prompt/routes.ts')).default, { prefix: '/api' })
afterAll(async () => {
    await app.close()
    mock.restore()
    for (const [i, key] of ['PROMPT_PORTAL_STATE_DIR', 'PROMPT_PORTAL_WORKER_TOKEN'].entries()) {
        if (before[i]) process.env[key] = before[i]
        else delete process.env[key]
    }
    await rm(dir, { recursive: true, force: true })
})

const url = '/api/prompt'
const headers = { id: 'one', authorization: 'Bearer test' }
const other = { ...headers, id: 'two' }
const worker = { url: url + '/worker', headers: { authorization: 'Bearer test-worker' } }

test('requires a session, active membership and separate worker authorization', async () => {
    expect((await app.inject({ url })).statusCode).toBe(401)
    expect((await app.inject({ url, headers: { ...headers, id: 'guest' } })).statusCode).toBe(403)
    expect((await app.inject({ url, headers: { ...headers, id: 'offline' } })).statusCode).toBe(503)
    expect((await app.inject({ ...worker, headers })).statusCode).toBe(401)
})

test('multipart, owner isolation, one worker claim, scoped file and completion', async () => {
    const form = new FormData()
    form.set('conversationId', 'test')
    form.set('threadId', 'chatgpt-test')
    form.set('prompt', 'test')
    form.set('files', new File(['test'], 'test.png', { type: 'image/png' }))
    const response = new Response(form)
    const contentType = response.headers.get('content-type')!
    const created = await app.inject({
        method: 'POST', url, payload: Buffer.from(await response.arrayBuffer()),
        headers: { ...headers, 'content-type': contentType },
    })
    expect(created.statusCode).toBe(200)
    const { id, threadId, conversationId } = created.json().items[0]
    const path = url + '?conversationId=test&threadId=chatgpt-test'
    expect((await app.inject({ url: path, headers: other })).json().items).toEqual([])
    const payload = { id, threadId, conversationId, action: 'delete' }
    expect((await app.inject({ method: 'POST', url, headers: other, payload })).statusCode).toBe(404)
    const claims = (await Promise.all([app.inject(worker), app.inject(worker)])).map(r => r.json().item).filter(Boolean)
    expect(claims).toHaveLength(1)
    const file = new URL(claims[0].files[0].url)
    expect(file.href).not.toContain('test-worker')
    expect((await app.inject({ url: file.pathname + file.search })).body).toBe('test')
    file.searchParams.delete('grant')
    expect((await app.inject({ url: file.pathname + file.search, headers: other })).statusCode).toBe(404)
    const done = await app.inject({ ...worker, method: 'POST', payload: { id, threadId, action: 'complete', result: 'done' } })
    expect(done.statusCode).toBe(200)
    expect((await app.inject({ url: path, headers })).json().items[0].result).toBe('done')
})
