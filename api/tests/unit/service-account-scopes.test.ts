import { describe, expect, mock, test } from 'bun:test'
mock.module('#db', () => ({
    default: async () => { throw new Error('Service accounts must not require a human session') },
    withTransaction: async () => { throw new Error('Service accounts must not require a human session') },
}))
const { hasHanasandInternalRouteAccess } = await import('../../src/utils/auth/organizationPageAccess.ts')
const { matchApiKeyScope } = await import('../../src/utils/auth/apiKeys.ts')
const { serviceAccountEndpoints, validateServiceAccountScopes, matchServiceAccountScope, withServiceAccountAuthenticationScope } = await import('../../src/utils/auth/serviceAccountScopes.ts')
const scopes = [{ method: 'GET', route: '/api/logs', enabled: true, limits: {}, id: 'scope' }]
const request = (method = 'GET', route = '/api/logs') => ({ method, url: route, routeOptions: { url: route }, headers: { id: 'administrator' }, apiKeyAuth: { serviceAccount: true, ownerId: 'svc_test', apiKey: { scopes } } })
describe('service account permissions', () => {
    test('scopes require a supported exact method and endpoint', () => {
        expect(validateServiceAccountScopes(scopes)).toBe(true)
        expect(validateServiceAccountScopes([])).toBe(true)
        for (const invalid of [[{ method: 'GET', route: '/api/*' }], [{ method: 'POST', route: '/api/logs' }], [{ method: 'GET', route: '/api/users' }], [scopes[0], scopes[0]], null]) expect(validateServiceAccountScopes(invalid)).toBe(false)
    })
    test('authentication check is always added once and remains independent of user choices', () => {
        const withDefault = withServiceAccountAuthenticationScope(scopes as any)
        expect(withDefault.map((scope: any) => scope.route)).toEqual(['/api/service-accounts/self', '/api/logs'])
        expect(withServiceAccountAuthenticationScope(withDefault)).toHaveLength(2)
        expect(serviceAccountEndpoints.some(endpoint => endpoint.route === '/api/service-accounts/self')).toBe(true)
    })
    test('Discord support actions have narrow service-account scopes', () => {
        expect(serviceAccountEndpoints).toContainEqual({ method: 'GET', route: '/api/support/discord/tickets', label: 'Read linked Discord support history' })
        expect(serviceAccountEndpoints).toContainEqual({ method: 'POST', route: '/api/support/discord/action', label: 'Manage linked Discord support chats' })
        expect(validateServiceAccountScopes([
            { method: 'GET', route: '/api/support/discord/tickets' },
            { method: 'POST', route: '/api/support/discord/action' },
        ])).toBe(true)
    })
    test('a selected endpoint grants only its specific method and route', async () => {
        expect((await hasHanasandInternalRouteAccess(request() as any)).valid).toBe(true)
        expect((await hasHanasandInternalRouteAccess(request('DELETE') as any)).valid).toBe(false)
        expect((await hasHanasandInternalRouteAccess(request('GET', '/api/metrics') as any)).valid).toBe(false)
    })
    test('disabled scopes and different methods do not match', () => {
        expect(matchApiKeyScope(scopes as any, 'POST', '/api/logs')).toBeNull()
        expect(matchApiKeyScope([{ ...scopes[0], enabled: false }] as any, 'GET', '/api/logs')).toBeNull()
    })
    test('service account scopes match concrete support ticket paths and deny other paths', () => {
        const messageScope = { method: 'GET', route: '/api/support/tickets/:id/messages', enabled: true }
        expect(matchServiceAccountScope([messageScope] as any, 'GET', '/api/support/tickets/ticket-123/messages')).toBe(messageScope)
        expect(matchServiceAccountScope([messageScope] as any, 'GET', '/api/support/tickets/ticket-123/messages?limit=20')).toBe(messageScope)
        expect(matchServiceAccountScope([messageScope] as any, 'POST', '/api/support/tickets/ticket-123/messages')).toBeNull()
        expect(matchServiceAccountScope([messageScope] as any, 'GET', '/api/support/tickets/ticket-123/status')).toBeNull()
        expect(matchServiceAccountScope([messageScope] as any, 'GET', '/api/support/tickets/ticket-123/messages/extra')).toBeNull()
        expect(matchServiceAccountScope([messageScope] as any, 'GET', '/api/support/tickets//messages')).toBeNull()
        expect(matchServiceAccountScope([{ ...messageScope, enabled: false }] as any, 'GET', '/api/support/tickets/ticket-123/messages')).toBeNull()
    })
})
