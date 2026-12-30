import { isIPv4 } from 'node:net'

export type Event = { host: string, backend: string, at: number, bytes: number, ms: number, status: number, visitor: string | null }

export function parseBatch(input: unknown, now = Date.now()): Event[] | null {
    if (!Array.isArray(input) || !input.length || input.length > 100) return null
    const rows: Event[] = []
    for (const item of input) {
        if (!item || typeof item !== 'object') return null
        const { host, backend, at, bytes, ms, status, visitor } = item
        if (typeof host !== 'string' || host.length > 253 || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(host)
            || typeof backend !== 'string' || backend.length > 21 || !/^\d+(?:\.\d+){3}:[1-9]\d{0,4}$/.test(backend)
            || !isIPv4(backend.split(':')[0]) || Number(backend.split(':')[1]) > 65535
            || !Number.isSafeInteger(at) || at > now + 5000 || at < now - 120000
            || !Number.isSafeInteger(bytes) || bytes < 0 || bytes > 1e14
            || !Number.isSafeInteger(ms) || ms < 0 || ms > 86400000
            || !Number.isInteger(status) || status < 100 || status > 599
            || (visitor !== null && (typeof visitor !== 'string' || !/^[a-f0-9]{40}$/.test(visitor)))) return null
        rows.push({ host, backend, at, bytes, ms, status, visitor })
    }
    return rows
}
