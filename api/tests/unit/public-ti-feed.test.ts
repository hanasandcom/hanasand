import { describe, expect, test } from 'bun:test'
import { feedPageLimit } from '../../src/handlers/ti/publicTiFeed.ts'
import { testApp, validateResponse } from '../helpers/public-ti-v1.ts'

describe('public threat feed pagination', () => {
    test('caps guests at 100 and signed-in accounts at the documented subscription tiers', () => {
        expect(feedPageLimit(false)).toBe(4)
        expect(feedPageLimit(true)).toBe(20)
        for (const [entitlement, pages] of [[1000, 40], [2000, 80], [5000, 200], [10000, 400]]) expect(feedPageLimit(true, entitlement)).toBe(pages)
        expect(feedPageLimit(true, 9999)).toBe(20)
    })

    test('returns globally paginated 25-item pages and rejects guest page five before fetching', async () => {
        const requests: URL[] = []
        const app = await testApp(async input => {
            requests.push(new URL(String(input)))
            return Response.json({ incidents: [{ id: 'incident-1', title: 'Recent incident', summary: 'Reported today.', firstSeenAt: '2026-12-20T12:00:00Z', assertionKind: 'inferred', reviewState: 'confirmed' }], total: 250 })
        })
        const fourth = await app.inject({ method: 'GET', url: '/api/v1/feed?page=4' })
        expect(fourth.statusCode).toBe(200)
        expect(validateResponse('/feed', 'get', 200, fourth.json())).toBe(true)
        expect(fourth.json().pagination).toMatchObject({ page: 4, limit: 25, total: 100, nextPage: null })
        expect(fourth.json().access.loginRequired).toBe(true)
        const fifth = await app.inject({ method: 'GET', url: '/api/v1/feed?page=5' })
        expect(fifth.statusCode).toBe(400)
        expect(fifth.json().error.message).toBe('Log in to see more.')
        expect(requests).toHaveLength(1)
        expect(requests[0].pathname).toBe('/v1/intel/incidents')
        expect(requests[0].searchParams.get('limit')).toBe('25')
        expect(requests[0].searchParams.get('page')).toBe('4')
    })
})
