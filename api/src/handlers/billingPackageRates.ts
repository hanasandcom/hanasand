export const includedSeat = 'One free AI seat stays active for the subscription owner after the monthly token pool runs out.'
export const starter = { seats: 1, ai: 5, compute: 3, logs: 5, browser: 5, checks: 5, intel: 10, monitoring: 1, scanner: 1 }
export type Package = typeof starter

// NOK per additional block above the starter allowance. AI quantities are millions of tokens.
const blocks = {
    seats: [1, 89], ai: [5, 19], compute: [1, 29], logs: [10, 24],
    browser: [10, 9], checks: [10, 9], intel: [10, 19], monitoring: [1, 19], scanner: [1, 29],
} as const

export const maximum = { seats: 100, ai: 1000, compute: 50, logs: 5000, browser: 1000, checks: 500, intel: 1000, monitoring: 250, scanner: 100 }
export const packageId = 'workspace-package'
export const bundles = [
    ['Starter', 49, starter],
    ['Developers', 99, { ...starter, ai: 20, browser: 15 }],
    ['Team', 149, { ...starter, seats: 2, ai: 20, browser: 15, checks: 15 }],
    ['Studio', 249, { ...starter, seats: 3, ai: 25, browser: 25, checks: 15, intel: 20 }],
    ['Operations', 499, { seats: 5, ai: 50, compute: 3, logs: 15, browser: 35, checks: 25, intel: 30, monitoring: 3, scanner: 2 }],
    ['Business', 999, { seats: 10, ai: 100, compute: 5, logs: 15, browser: 55, checks: 35, intel: 50, monitoring: 5, scanner: 3 }],
    ['Scale', 1999, { seats: 20, ai: 200, compute: 10, logs: 25, browser: 105, checks: 55, intel: 100, monitoring: 10, scanner: 5 }],
    ['Enterprise', 2499, { seats: 25, ai: 250, compute: 12, logs: 25, browser: 155, checks: 75, intel: 150, monitoring: 15, scanner: 8 }],
] as const
export const packages = bundles.map(([name]) => name)

export function estimate(limits: Package, legacy = false, previousRates = legacy) {
    const keys = Object.keys(starter) as (keyof Package)[]
    if (!limits || typeof limits !== 'object' || Object.keys(limits).length !== keys.length) return null
    if (keys.some(key => !Number.isSafeInteger(limits[key]) || limits[key] > maximum[key] || limits[key] < (key === 'ai' || key === 'seats' ? 1 : 0))) return null
    if (limits.ai < starter.ai * limits.seats) return null
    // Preserve the original per-block price for subscriptions created before bundles.
    const candidates = legacy ? bundles.slice(0, 1) : bundles
    return candidates.map(([name, base, allowance]) => {
        const items = keys.map(key => {
            const previousCompute = name === 'Studio' ? 2 : name === 'Operations' || allowance.compute > 3 ? allowance.compute : 1
            const included = key === 'compute' && previousRates ? previousCompute : key === 'ai' ?
                allowance.ai + Math.max(0, limits.seats - allowance.seats) * starter.ai : allowance[key]
            const [units, price] = blocks[key]
            const extra = Math.ceil(Math.max(0, limits[key] - included) / units)
            return { key, price: extra * price, included, units, rate: price }
        })
        const total = items.reduce((sum, item) => sum + item.price, Number(base))
        return { name, base, items, freeAiSeats: 1, additionalSeats: limits.seats - 1, total }
    }).sort((a, b) => a.total - b.total)[0]
}
