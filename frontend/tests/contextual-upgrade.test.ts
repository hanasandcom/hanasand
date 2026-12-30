import { expect, test } from 'bun:test'
import { estimate, packageId, starter } from '../src/app/pricing/estimate'
import { deltaLabel, loadUpgrade, upgradeFor } from '../src/app/pricing/upgrade'

const paid = (limits = starter) => ({
    quotas: [], history: [], packageSubscription: { active: true, monthlyNok: estimate(limits)!.total },
    entitlements: [{ planId: packageId, quotas: { ...limits, members: ['private'] } }],
})
const meter = (key: string, limit: number, used = limit) => ({ key, used, limit, remaining: limit - used })

test('near quota upgrades preserve all paid quantities and use actual monthly price', () => {
    const data = paid({ ...starter, compute: 4, monitoring: 2 })
    data.packageSubscription.monthlyNok = 89
    const result = upgradeFor(data, meter('aiTokens', 5e6, 4e6))!
    expect(result.href).toBe('/pricing?upgrade=aiTokens')
    expect(result.limits).toEqual({ ...starter, ai: 10, compute: 4, monitoring: 2 })
    expect(result.delta).toBe(estimate(result.limits)!.total - 89)
    expect(deltaLabel(0)).toBe('Same monthly price')
    expect(deltaLabel(-5)).toBe('−5 kr/month')
})

test('all paid products use the correct block and preserve included AI on seat changes', () => {
    for (const [id, limit, key, next] of [
        ['seats', 1, 'seats', 2], ['compute', 3, 'compute', 4], ['browser', 5, 'browser', 15],
        ['checks', 5, 'checks', 15], ['monitoredTargets', 1, 'scanner', 2], ['watchTerms', 1, 'monitoring', 2],
        ['searchesPerDay', 10, 'intel', 20], ['logBytes', 5e9, 'logs', 15],
    ] as const) {
        const result = upgradeFor(paid(), meter(id, limit))!
        expect(result.limits[key]).toBe(next)
        expect(result.limits.ai).toBe(id === 'seats' ? 10 : 5)
    }
})

test('forecast rounds up to whole blocks and existing overage gets headroom', () => {
    const reading = { ...meter('logBytes', 5e9, 2e9), startsAt: '2026-01-01T00:00Z', resetsAt: '2026-02-01T00:00Z' }
    expect(upgradeFor(paid(), reading, Date.parse('2026-01-04T00:00Z'))?.limits.logs).toBe(25)
    expect(upgradeFor(paid(), meter('compute', 3, 6))?.next).toBe(7)
    expect(upgradeFor({ history: [], quotas: [] }, meter('compute', 3))?.delta).toBe(78)
})

test('invalid, stale, inactive and out of range navigation cannot propose a purchase', async () => {
    const data = paid()
    for (const m of [meter('monthlyNok', 1), meter('seats', 2), meter('compute', 3, 1), meter('compute', 3, 50)]) {
        expect(upgradeFor(data, m)).toBeNull()
    }
    data.packageSubscription.active = false
    expect(upgradeFor(data, meter('seats', 1))).toBeNull()
    expect(await loadUpgrade('__proto__', new AbortController().signal)).toBeNull()
})

test('usage shows a meter-only link and pricing reloads current allowances before proposing an upgrade', async () => {
    const { default: Usage } = await import('../src/app/dashboard/subscription/usage')
    const { createElement } = await import('react')
    const { renderToStaticMarkup } = await import('react-dom/server')
    const data = { ...paid(), quotas: [meter('aiTokens', 5e6)] }
    const html = renderToStaticMarkup(createElement(Usage, { data, children: null, refresh() {} }))
    expect(html).toContain('href="/pricing?upgrade=aiTokens"')
    expect(html).toContain('+19 kr/month')
    const original = globalThis.fetch
    try {
        globalThis.fetch = (async (url, options) => {
            expect(url).toBe('/api/billing/status')
            expect(options?.cache).toBe('no-store')
            return Response.json({ ...paid({ ...starter, logs: 75 }), quotas: data.quotas })
        }) as typeof fetch
        const next = await loadUpgrade('aiTokens', new AbortController().signal)
        expect(next?.limits.logs).toBe(75)
        expect(next?.floor).toEqual({ ...starter, logs: 75 })
    } finally {
        globalThis.fetch = original
    }
})
