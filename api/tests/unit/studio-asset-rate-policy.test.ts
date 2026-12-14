import { expect, test } from 'bun:test'
import { studioAssetRule } from '../../src/plugins/rateLimitPolicy.ts'

const settings = {
    enabled: true,
    defaults: { anonymous: { windowMs: 60000, maxRequests: 90 }, authenticated: { windowMs: 60000, maxRequests: 1800 }, internal: { windowMs: 60000, maxRequests: 6000 } },
    overrides: [], updatedAt: null, updatedBy: null,
} as RateLimitSettings

test('only anonymous immutable asset reads use their own larger quota', () => {
    expect(studioAssetRule(settings, 'GET', '/api/studio/building-assets/:id', 'anonymous')).toEqual({ windowMs: 60000, maxRequests: 360 })
    expect(studioAssetRule(settings, 'POST', '/api/studio/building-assets/:id', 'anonymous')).toBeNull()
    expect(studioAssetRule(settings, 'GET', '/api/studio/pages', 'anonymous')).toBeNull()
    expect(studioAssetRule(settings, 'GET', '/api/studio/building-assets/:id', 'authenticated')).toBeNull()
    const configured = { ...settings, overrides: [{ enabled: true, scope: 'anonymous', method: 'GET', route: '/api/studio/building-assets/:id', windowMs: 30000, maxRequests: 25 }] } as RateLimitSettings
    expect(studioAssetRule(configured, 'GET', '/api/studio/building-assets/:id', 'anonymous')).toEqual({ windowMs: 30000, maxRequests: 25 })
})
