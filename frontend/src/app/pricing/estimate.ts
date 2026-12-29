export const includedSeat = 'One free AI seat stays active after you use all your monthly messages.'
export const starter = { seats: 1, ai: 250, compute: 1, logs: 5, browser: 5, checks: 5, intel: 10, monitoring: 1, scanner: 1 }
export type Package = typeof starter

// NOK per additional block above the starter allowance. Quote estimates only.
const blocks = {
    seats: [1, 89], ai: [250, 29], compute: [1, 29], logs: [10, 24],
    browser: [10, 9], checks: [10, 9], intel: [10, 19], monitoring: [1, 19], scanner: [1, 29],
} as const

export function estimate(limits: Package) {
    const keys = Object.keys(starter) as (keyof Package)[]
    if (keys.some(key => !Number.isSafeInteger(limits[key]) || limits[key] < (key === 'ai' || key === 'seats' ? 1 : 0))) return null
    if (limits.ai < starter.ai * limits.seats) return null
    const items = keys.map(key => {
        const included = key === 'ai' ? limits.seats * starter.ai : starter[key]
        const [units, price] = blocks[key]
        const extra = Math.ceil(Math.max(0, limits[key] - included) / units)
        return { key, price: extra * price, included, units, rate: price }
    })
    return { items, freeAiSeats: 1, additionalSeats: limits.seats - 1, total: items.reduce((sum, item) => sum + item.price, 49) }
}
