export function safePath(path: string) {
    return /^\/(?:healthz?|readyz?|api\/health|status|livez)?\/?$/i.test(path) && path !== '//'
}

export type Reading = {
    cpu: number, memory: number, incoming: number, outgoing: number, status: number, latency: number | null
}

export function parseTelemetry(text: string): Reading {
    const { cpu, memory, incoming, outgoing, status, latency } = JSON.parse(text)
    if (![cpu, memory, incoming, outgoing].every(n => Number.isFinite(n) && n >= 0 && n <= 1e10)
        || (status === 0 ? latency !== null : !Number.isInteger(status) || status < 100 || status > 599
            || !Number.isFinite(latency) || latency < 0 || latency > 15000)) throw Error('Invalid telemetry')
    return { cpu, memory, incoming, outgoing, status, latency }
}
