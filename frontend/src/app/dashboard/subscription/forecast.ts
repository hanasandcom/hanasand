export function forecast(meter: {startsAt?: string, resetsAt?: string, used: number | null}, now = Date.now()) {
    const start = Date.parse(meter.startsAt || '')
    const end = Date.parse(meter.resetsAt || '')
    if (meter.used == null || !Number.isFinite(start) || !Number.isFinite(end) || now >= end || now-start < 86400000) return null
    return Math.ceil(meter.used * (end-start) / (now-start))
}
