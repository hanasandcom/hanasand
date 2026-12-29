export const includedSeat = 'One free AI seat stays active for the subscription owner after the monthly token pool runs out.'
export const starter = { seats: 1, ai: 5, compute: 1, logs: 5, browser: 5, checks: 5, intel: 10, monitoring: 1, scanner: 1 }
export type Package = typeof starter

// NOK per additional block above the starter allowance. AI quantities are millions of tokens.
const blocks = {
    seats: [1, 89], ai: [5, 19], compute: [1, 29], logs: [10, 24],
    browser: [10, 9], checks: [10, 9], intel: [10, 19], monitoring: [1, 19], scanner: [1, 29],
} as const

export const maximum = { seats: 100, ai: 1000, compute: 50, logs: 5000, browser: 1000, checks: 500, intel: 1000, monitoring: 250, scanner: 100 }
export const packageId = 'workspace-package'
export const packages = ['Starter', 'Developers', 'Team', 'Operations'] as const

export function estimate(limits: Package) {
    const keys = Object.keys(starter) as (keyof Package)[]
    if (!limits || typeof limits !== 'object' || Object.keys(limits).length !== keys.length) return null
    if (keys.some(key => !Number.isSafeInteger(limits[key]) || limits[key] > maximum[key] || limits[key] < (key === 'ai' || key === 'seats' ? 1 : 0))) return null
    if (limits.ai < starter.ai * limits.seats) return null
    const items = keys.map(key => {
        const included = key === 'ai' ? limits.seats * starter.ai : starter[key]
        const [units, price] = blocks[key]
        const extra = Math.ceil(Math.max(0, limits[key] - included) / units)
        return { key, price: extra * price, included, units, rate: price }
    })
    return { items, freeAiSeats: 1, additionalSeats: limits.seats - 1, total: items.reduce((sum, item) => sum + item.price, 49) }
}
