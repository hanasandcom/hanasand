import { expect, mock, test } from 'bun:test'
import type { FastifyRequest } from 'fastify'
mock.module('#constants', () => ({ default: { vm_api_token: 'test-service' } }))
const { internalTokenRoutes, matchesInternalTokenRoute } = await import('../../src/plugins/rateLimitPolicy.ts')

test('only the exact POST route with a valid service token uses the AI service identity', () => {
    const path = '/api/internal/ai-agent-tools'
    const service = internalTokenRoutes.get('POST ' + path)!
    expect(service).toBe('service:ai-agent-tools')
    expect(internalTokenRoutes.has('GET ' + path)).toBe(false)
    expect(internalTokenRoutes.has('POST ' + path + '/other')).toBe(false)
    const matches = (authorization?: string) => matchesInternalTokenRoute({ headers: { authorization } } as FastifyRequest, service)
    expect(matches()).toBe(false)
    expect(matches('Bearer not-a-service')).toBe(false)
    expect(matches('Bearer test-service')).toBe(true)
})
