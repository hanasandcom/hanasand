export type Reading = {
    at: string, deployment: string, cpu: number | null, memory: number | null, incoming: number | null,
    outgoing: number | null, latency: number | null, status: number | null,
}

export function summarizeTelemetry(rows: Reading[]) {
    const probes = rows.filter(row => row.status !== null)
    const average = (key: 'cpu' | 'memory' | 'latency') => {
        const values = probes.map(row => row[key]).filter(value => value !== null)
        return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null
    }
    const share = (match: (status: number) => boolean) =>
        probes.length ? 100 * probes.filter(row => match(row.status!)).length / probes.length : null
    return {
        cpu: average('cpu'), memory: average('memory'), latency: average('latency'),
        incoming: probes.at(-1)?.incoming ?? null, outgoing: probes.at(-1)?.outgoing ?? null,
        uptime: share(status => status >= 200 && status < 400), errors: share(status => status >= 500),
        checks: probes.length, unavailable: rows.length - probes.length,
    }
}

export function series(rows: Reading[], minutes: number) {
    const groups = new Map<number, Reading[]>()
    for (const row of rows) {
        const at = Math.floor(Date.parse(row.at) / (60000 * minutes)) * minutes * 60000
        const group = groups.get(at) ?? []
        group.push(row)
        groups.set(at, group)
    }
    return [...groups].map(([at, group]) => ({ at, ...summarizeTelemetry(group) }))
}
