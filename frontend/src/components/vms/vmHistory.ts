import { previewEndpoint } from '../../utils/toolHandoffs'

export function serviceCheck(type: string, hostname: string | null) {
    if (type !== 'http' || !hostname) return null
    const alias = hostname.split('.')[0]
    return previewEndpoint(alias) === 'https://' + hostname + '/' ? '/test?preview=' + alias : null
}

function reading(value: unknown) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null
    const numeric = Number(value)
    return Number.isFinite(numeric) && numeric >= 0 ? numeric : null
}

export const quantities = [
    ['CPU', 'cpu_usage_percent', '%'],
    ['Memory', 'ram_used_mb', ' MB'],
    ['Disk', 'disk_used_mb', ' MB'],
    ['Inbound', 'net_in_kbps', ' kbps'],
    ['Outbound', 'net_out_kbps', ' kbps'],
] as const

export function vmHistory(samples: VMMetrics[], name: string) {
    const ordered = new Map<number, VMMetrics>()
    for (const sample of samples) {
        const timestamp = Date.parse(sample.created_at)
        if (sample.name === name && Number.isFinite(timestamp) && !ordered.has(timestamp)) ordered.set(timestamp, sample)
    }
    return [...ordered.entries()].sort(([a], [b]) => b - a).slice(0, 120).map(([stamp, sample]) => ({
        stamp: new Date(stamp).toISOString(),
        values: quantities.map(([, key]) => reading(sample[key])),
    }))
}

export function historyCsv(rows: ReturnType<typeof vmHistory>) {
    return [['created_at', ...quantities.map(([, key]) => key)].join(','),
        ...rows.map(row => [row.stamp, ...row.values].join(','))].join('\r\n')
}

export function canCopyDisk(vm: VM, workspace: {
    organizationId: string, organizationName: string, organizations: { id: string, role?: string }[],
    loading: boolean, unavailable: boolean, switching: boolean, serviceAccount: boolean,
}) {
    if (!vm.can_manage || vm.deleted_at || vm.delete_after || vm.instance_missing || vm.config_image_os === 'PureDarwin'
        || !['running', 'stopped'].includes(vm.status?.toLowerCase()) || workspace.switching || workspace.serviceAccount
        || workspace.loading || workspace.unavailable) return false
    if (!vm.organization_id) return !workspace.organizationId && !workspace.organizationName
    return workspace.organizationId === vm.organization_id
        && workspace.organizations.some(org => org.id === vm.organization_id && (org.role === 'owner' || org.role === 'admin'))
}
