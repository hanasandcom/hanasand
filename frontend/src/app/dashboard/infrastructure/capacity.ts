function reading(value: unknown) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return NaN
    const n = Number(value)
    return Number.isFinite(n) && n >= 0 ? n : NaN
}

export function capacityPlan(samples: VMMetrics[], name: string, now: number) {
    const readings = new Map<number, { cpu: number, memory: number, disk: number }>()
    for (const s of samples) {
        const time = Date.parse(s.created_at)
        if (s.name !== name || s.power_state !== 'on' || !Number.isFinite(time)
            || time > now || now - time > 86400000 || readings.has(time)) continue
        const cores = reading(s.cpu_cores)
        const usage = reading(s.cpu_usage_percent)
        const memory = reading(s.ram_used_mb)
        const disk = reading(s.disk_used_mb)
        if (!Number.isInteger(cores) || !cores || !(usage <= 100) || !(memory > 0) || !(disk > 0)) continue
        readings.set(time, { cpu: cores * usage / 100, memory, disk })
    }
    const rows = [...readings].sort(([a], [b]) => b - a).slice(0, 120)
    if (rows.length < 5) return null
    const peak = (key: 'cpu' | 'memory' | 'disk') => Math.max(...rows.map(([, metrics]) => metrics[key]))
    const cpu = peak('cpu')
    const memory = peak('memory')
    const disk = peak('disk')
    return {
        cpu, memory, disk, count: rows.length, latest: rows[0][0], earliest: rows[rows.length - 1][0],
        suggested: {
            cpu: String(Math.max(1, Math.ceil(cpu * 1.25))),
            memory: String(Math.max(2, Math.ceil(memory * 1.25 / 1024))),
            disk: String(Math.max(20, Math.ceil(disk * 1.25 / 1024))),
        },
    }
}

export function networkAddress(address?: string) {
    if (!address || address === '0.0.0.0') return 'IPv4 unavailable'
    const octets = address.split('.')
    if (octets.length !== 4 || octets.some(s => !/^(0|[1-9]\d{0,2})$/.test(s) || Number(s) > 255)) return 'IPv4 unavailable'
    const [a, b] = octets.map(Number)
    const local = a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)
    return (local ? 'Private IPv4 · ' : 'IPv4 · ') + address
}

export function canProvision(vm: VM, workspace: {
    organizationId: string, organizationName: string, organizations: { id: string, role?: string }[],
    switching: boolean, serviceAccount: boolean, unavailable: boolean, loading: boolean,
}) {
    if (workspace.switching || workspace.serviceAccount || workspace.loading || workspace.unavailable
        || !vm.can_manage || vm.deleted_at || vm.delete_after || vm.instance_missing) return false
    if (!vm.organization_id) return !workspace.organizationId && !workspace.organizationName
    return vm.organization_id === workspace.organizationId
        && workspace.organizations.some(org => org.id === vm.organization_id && (org.role === 'owner' || org.role === 'admin'))
}
