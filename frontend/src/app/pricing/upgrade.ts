import { estimate, maximum, packageId, starter, type Package } from './estimate'
import { forecast } from '../dashboard/subscription/forecast'
import type { Meter, UsageData } from '../dashboard/subscription/usage'

const resources = [
    ['seats', 'seats', 1, 'seats'],
    ['aiTokens', 'ai', 1_000_000, 'M tokens'],
    ['compute', 'compute', 1, 'instances'],
    ['logBytes', 'logs', 1_000_000_000, 'GB logs'],
    ['browser', 'browser', 1, 'Sandbox runs'],
    ['checks', 'checks', 1, 'load tests'],
    ['searchesPerDay', 'intel', 1, 'searches/day'],
    ['watchTerms', 'monitoring', 1, 'watch terms'],
    ['monitoredTargets', 'scanner', 1, 'scanner targets'],
] as const

export function deltaLabel(delta: number) {
    return delta === 0 ? 'Same monthly price' : (delta > 0 ? '+' : '−') + Math.abs(delta) + ' kr/month'
}

export function upgradeFor(data: UsageData, meter: Meter, now = Date.now()) {
    const resource = resources.find(([id]) => id === meter.key)
    const { used, limit } = meter
    if (!resource || used == null || limit == null || !Number.isSafeInteger(used) || !Number.isSafeInteger(limit)
        || used < 0 || limit < 0 || (!limit && !used)) return null
    const projected = forecast(meter, now) ?? used
    if (used < limit * 0.8 && projected <= limit) return null

    const [, key, scale, unit] = resource
    const paid = data.packageSubscription
    const current = data.entitlements?.find(e => e.planId === packageId)?.quotas
    const limits = { ...starter }
    if (paid || current) {
        if (!paid?.active || !current || !Number.isSafeInteger(paid.monthlyNok) || paid.monthlyNok <= 0) return null
        // Strip subscription metadata and member identities before constructing the quote.
        for (const k of Object.keys(starter) as (keyof Package)[]) limits[k] = current[k]
        if (limit !== limits[key] * scale) return null
    } else if (!['browser', 'compute', 'logBytes'].includes(meter.key) || limit > starter[key] * scale) return null
    limits.compute = Math.max(starter.compute, limits.compute)
    const item = estimate(limits)?.items.find(i => i.key === key)
    if (!item) return null
    const required = Math.max(Math.floor(Math.max(used, limit) / scale) + 1, Math.ceil(projected / scale))
    if (!Number.isSafeInteger(required) || required > maximum[key]) return null
    const blocks = Math.max(0, Math.ceil((required - item.included) / item.units))
    const floor = paid ? { ...limits } : undefined
    const next = Math.max(limits[key], Math.min(maximum[key], item.included + blocks * item.units))
    if (key === 'seats') limits.ai = Math.min(maximum.ai, limits.ai + (next - limits.seats) * starter.ai)
    limits[key] = next
    const quote = estimate(limits)
    if (!quote) return null
    const monthly = paid?.monthlyNok ?? 0
    return { limits, floor, key, unit, before: limit / scale, next, monthly, total: quote.total,
        delta: quote.total - monthly, name: quote.name, href: '/pricing?upgrade=' + meter.key }
}

export type Upgrade = NonNullable<ReturnType<typeof upgradeFor>>

// Only a meter ID is accepted from navigation. Rebuild from authenticated, current readings.
export async function loadUpgrade(key: string, signal: AbortSignal) {
    if (!resources.some(([id]) => key === id)) return null
    const response = await fetch('/api/billing/status', { cache: 'no-store', signal })
    if (!response.ok) return null
    const data: UsageData = await response.json()
    const meter = data.quotas.find(m => m.key === key)
    return meter ? upgradeFor(data, meter) : null
}
