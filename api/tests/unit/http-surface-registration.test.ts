import { afterAll, expect, test } from 'bun:test'
import Fastify from 'fastify'

const originalApiHttpOnly = process.env.API_HTTP_ONLY
process.env.API_HTTP_ONLY = '1'
const { registerHttpSurface } = await import('../../src/registerHttpSurface.ts')

afterAll(() => {
    if (originalApiHttpOnly === undefined) delete process.env.API_HTTP_ONLY
    else process.env.API_HTTP_ONLY = originalApiHttpOnly
})

test('registers public TI and application routes without exposing internal TI routes', async () => {
    const app = Fastify({ logger: false })
    try {
        registerHttpSurface(app, { httpWorkerOnly: true })
        await app.ready()
        expect(app.hasRoute({ method: 'POST', url: '/api/v1/ti/search/batch' })).toBe(true)
        expect(app.hasRoute({ method: 'GET', url: '/api/internal/ti/organization-context/:id' })).toBe(false)
        expect(app.hasRoute({ method: 'GET', url: '/api/app' })).toBe(true)
        expect(app.hasRoute({ method: 'POST', url: '/mill' })).toBe(true)
        expect(app.hasRoute({ method: 'GET', url: '/' })).toBe(true)
    } finally {
        await app.close()
    }
})

test('permits the mail site to call the public API and read refreshed session headers', async () => {
    const app = Fastify({ logger: false })
    try {
        registerHttpSurface(app, { httpWorkerOnly: true })
        await app.ready()
        const response = await app.inject({
            method: 'OPTIONS',
            url: '/api/mail/overview',
            headers: {
                origin: 'https://mail.hanasand.com',
                'access-control-request-method': 'GET',
                'access-control-request-headers': 'authorization,id',
            },
        })
        expect(response.statusCode).toBe(204)
        expect(response.headers['access-control-allow-origin']).toBe('https://mail.hanasand.com')
        expect(response.headers['access-control-allow-headers']).toContain('authorization')
        expect(response.headers['access-control-expose-headers']).toContain('x-access-token')
        expect(response.headers['access-control-expose-headers']).toContain('x-access-token-expires-at')
    } finally {
        await app.close()
    }
})
