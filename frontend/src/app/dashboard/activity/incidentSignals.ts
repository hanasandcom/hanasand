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

type Release = { vm_name: string, service_name: string, revision: string, live: boolean, status: string }

export function incidentRevision(releases: Release[], vm: string, service: string) {
    const current = releases.filter(r => r.live && r.status === 'current' && r.vm_name === vm && r.service_name === service)
    if (current.length !== 1 || !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/i.test(current[0].revision)) return null
    return current[0].revision
}

type Reading = {
    capturedAt: string, hours: number, revision: string | null, monitorFailures: number | null,
    logs: ReturnType<typeof logWindow> | null,
    signals: { resources: { samples: number, peak_cpu: number | null, peak_ram: number | null } }
}

export function incidentComparison(first: Reading, next: Reading) {
    if (first.hours !== next.hours || !(Date.parse(first.capturedAt) < Date.parse(next.capturedAt))) return []
    function fields(r: Reading) {
        const vm = r.signals.resources
        return [
            r.revision?.slice(0, 10),
            r.logs?.sampled ? r.logs.severe + ' / ' + r.logs.sampled : null,
            r.monitorFailures,
            vm.samples && vm.peak_cpu !== null ? vm.peak_cpu + '%' : null,
            vm.samples && vm.peak_ram !== null ? vm.peak_ram + '%' : null,
        ]
    }
    const a = fields(first)
    const b = fields(next)
    return ['Live revision', 'Severe / sampled logs', 'Monitor failures', 'Peak CPU', 'Peak RAM']
        .map((label, i) => ({ label, before: a[i] ?? '—', after: b[i] ?? '—' }))
}
