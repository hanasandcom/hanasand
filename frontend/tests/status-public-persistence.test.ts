import { expect, test } from 'bun:test'
import { toPublicServiceStatus, retainVerifiedStatus, isVerifiedStatus } from '@/utils/status/publicStatus'
import getStatus, { unavailableServiceStatus } from '@/utils/status/getStatus'
import { serviceCheck } from './status-public-fixtures'
import { asFetch } from './helpers/fetch'

test('unavailable status stays unverified instead of becoming synthetic healthy status', async () => {
    expect(unavailableServiceStatus()).toEqual({
        overall: 'unknown',
        monitoring: 'unavailable',
        generated_at: '',
        checks: [],
        history: [],
        incidents: [],
    })
    expect(toPublicServiceStatus(unavailableServiceStatus())).toMatchObject({ overall: 'unknown', monitoring: 'unavailable' })

})

test('status fetch failures preserve the unavailable contract for transport and non-2xx responses', async () => {
    const originalFetch = globalThis.fetch
    try {
        globalThis.fetch = asFetch((async () => { throw new Error('status backend unavailable') }))
        await expect(getStatus()).resolves.toEqual(unavailableServiceStatus())

        globalThis.fetch = asFetch((async () => new Response(null, { status: 503 })))
        await expect(getStatus()).resolves.toEqual(unavailableServiceStatus())
    } finally {
        globalThis.fetch = originalFetch
    }
})

test('missing monitoring retains the last verified snapshot and never invents a refresh time', () => {
    const at = new Date().toISOString()
    const raw = { overall: 'up' as const, generated_at: at, checks: [
        serviceCheck('core', 'API health', at), serviceCheck('website', 'Public website', at),
        serviceCheck('threat-intelligence', 'Public search', at), serviceCheck('threat-intelligence', 'Processing backlog', at),
        serviceCheck('threat-intelligence', 'Source collection', at), serviceCheck('dark-web-monitoring', 'Monitoring workspace', at), serviceCheck('dark-web-monitoring', 'Latest activity', at),
    ], history: [], incidents: [] }
    const verified = toPublicServiceStatus(raw)
    expect(isVerifiedStatus(verified)).toBe(true)
    const failed = retainVerifiedStatus(toPublicServiceStatus(unavailableServiceStatus()), verified)
    expect(failed).toMatchObject({ overall: 'up', monitoring: 'unavailable', last_verified_at: at })
    expect(failed.checks).toHaveLength(7)
    expect(failed.checks.every(check => check.status === 'up' && check.checked_at === at)).toBe(true)
    expect(isVerifiedStatus(failed)).toBe(false)
    const stale = toPublicServiceStatus(raw, Date.now() + 6 * 60_000)
    expect(stale).toMatchObject({ overall: 'unknown', monitoring: 'unavailable', last_verified_at: at })
    raw.checks[0].status = 'down'
    expect(toPublicServiceStatus(raw).overall).toBe('degraded')
})
