import { expect, mock, test } from 'bun:test'
import type { FastifyRequest } from 'fastify'
mock.module('#db', () => ({
    default: async () => ({ rows: [] }),
    withReadDatabase: async (work: () => Promise<unknown>) => work()
}))
mock.module('#utils/auth/apiKeys.ts', () => ({ validateApiKey: async () => null }))
mock.module('#utils/auth/session.ts', () => ({ validateSession: async () => null }))
mock.module('#utils/auth/organizationPageAccess.ts', () => ({
    HANASAND_ORGANIZATION_ID: 'synthetic-org',
    hasHanasandInternalPageAccess: async () => false
}))
mock.module('#utils/auth/deviceProofRequest.ts', () => ({
    deviceProofFromRequest: () => ({
        proof: 'synthetic-proof',
        method: 'GET',
        url: 'https://api.hanasand.com/api/organizations'
    }),
    hasTrustedServerSession: () => false
}))
const { resolveRateLimitActor } = await import('../../src/plugins/rateLimitActor.ts')
const request = (config: unknown, url = '/api/organizations') =>
    ({
        ip: '127.0.0.1',
        method: 'GET',
        url,
        routeOptions: { url, config },
        headers: {
            authorization: 'Bearer synthetic-token',
            id: 'synthetic-user',
            'authentication-owner': 'identity'
        }
    }) as unknown as FastifyRequest

test('only registered Identity proxies use bounded IP actor without consuming proof', async () => {
    let checks = 0
    const validate = async () => {
        checks++
        return null
    }
    expect(
        await resolveRateLimitActor(request({ authenticationOwner: 'identity' }), async () => null, validate)
    ).toEqual({ scope: 'anonymous', identifier: 'ip:127.0.0.1' })
    expect(checks).toBe(0)
    expect((await resolveRateLimitActor(request({}), async () => null, validate)).invalidSession).toBe(true)
    expect(
        (
            await resolveRateLimitActor(
                request({ authenticationOwner: 'identity' }, '/api/organizations/org/api-keys'),
                async () => null,
                validate
            )
        ).invalidSession
    ).toBe(true)
    expect(checks).toBe(2)
})

test('prompt session checks include membership and worker credentials stay on the IP quota', async () => {
    const slugs: Array<string | undefined> = []
    const validate = async (input: { organizationSlug?: string }) => {
        slugs.push(input.organizationSlug)
        return null
    }
    for (const url of ['/api/prompt', '/api/prompt/file']) {
        await resolveRateLimitActor(request({}, url), async () => null, validate)
    }
    const actor = await resolveRateLimitActor(request({}, '/api/prompt/worker'), async () => null, validate)
    expect(slugs).toEqual(['hanasand', 'hanasand'])
    expect(actor).toEqual({ scope: 'anonymous', identifier: 'ip:127.0.0.1' })
})


test('Studio music validates the single-use proof once with membership for handler reuse', async () => {
    const { hanasandOrganizationSession } = await import('../../src/utils/thesisAccess.ts')
    for (const url of ['/api/studio/music/items', '/api/studio/music/audio/:id', '/api/studio/music/generate']) {
        const req = request({}, url)
        let checks = 0
        const session = {
            user: { id: 'synthetic-user' },
            session: { token: 'synthetic-token' },
            organizationMember: true,
            organizationMembership: { role: 'owner', status: 'active' },
        }
        const validate = async (input: { organizationSlug?: string }) => {
            checks++
            expect(input.organizationSlug).toBe('hanasand')
            return session as never
        }
        await resolveRateLimitActor(req, async () => null, validate)
        expect(await hanasandOrganizationSession('synthetic-user', 'synthetic-token', undefined, req)).toBe(session)
        expect(checks).toBe(1)
    }
})
