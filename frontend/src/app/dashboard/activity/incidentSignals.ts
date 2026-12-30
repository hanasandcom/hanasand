type Row = { event_timestamp: string, normalized: { severity: string, service: string } }

export function logWindow(rows: Row[], service: string, launch: string, now: number, hours: number) {
    const start = now - hours * 3600000
    const sampled = rows.filter(r => r.normalized?.service === service
        && Date.parse(r.event_timestamp) >= start && Date.parse(r.event_timestamp) <= now).slice(0, 100)
    const severe = sampled.filter(r => /^(critical|high|error|fatal)$/i.test(r.normalized.severity))
    const afterLaunch = Date.parse(launch) >= start && Date.parse(launch) <= now
        ? severe.filter(r => Date.parse(r.event_timestamp) >= Date.parse(launch)).length : null
    return { sampled: sampled.length, severe: severe.length, afterLaunch }
}

export type Health = { state: 'healthy' | 'unhealthy' | 'starting', checkedAt: string,
    streak: number, seconds: number, restarts: number }

export function healthComparison(before: Health | undefined, latest: Health) {
    if (latest.state === 'starting') return 'Still starting. Check again after the warm-up period.'
    if (latest.state !== 'healthy') return 'Unhealthy. Review the logs and rollback conditions.'
    if (before?.state === 'unhealthy' && Date.parse(before.checkedAt) < Date.parse(latest.checkedAt)) {
        return 'The container now passes its health check. Confirm public availability before closing the incident.'
    }
    return 'Container health check passed. This does not verify public availability.'
}
