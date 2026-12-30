import { expect, test } from 'bun:test'
import { canCopyDisk, historyCsv, serviceCheck, vmHistory } from '../src/components/vms/vmHistory'

const sample = (index: number, name = 'alpha') => ({
    name, created_at: new Date(index * 1000).toISOString(), cpu_usage_percent: index,
    ram_used_mb: '154.6', disk_used_mb: null, net_in_kbps: -2, net_out_kbps: '=1+2',
}) as unknown as VMMetrics

test('history keeps only the newest 120 unique valid samples of the requested machine', () => {
    const incoming = Array.from({ length: 126 }, (_, index) => sample(index))
    const rows = vmHistory([...incoming, sample(125), sample(999, 'other'), { ...sample(1), created_at: 'invalid' }], 'alpha')
    expect(rows).toHaveLength(120)
    expect(rows[0].values).toEqual([125, 154.6, null, null, null])
    expect(rows.at(-1)?.values[0]).toBe(6)
    expect(incoming[0].cpu_usage_percent).toBe(0)
    expect(vmHistory([], 'alpha')).toEqual([])
})

test('export preserves zero, blanks unknown readings and omits arbitrary machine data', () => {
    const csv = historyCsv(vmHistory([sample(0)], 'alpha'))
    expect(csv.split('\r\n')).toEqual([
        'created_at,cpu_usage_percent,ram_used_mb,disk_used_mb,net_in_kbps,net_out_kbps',
        '1970-01-01T00:00:00.000Z,0,154.6,,,',
    ])
})

test('public service checks accept only an exact published HTTP alias', () => {
    expect(serviceCheck('http', 'store.hanasand.com')).toBe('/test?preview=store')
    expect(serviceCheck('tcp', 'store.hanasand.com')).toBeNull()
    expect(serviceCheck('http', 'store.hanasand.com.invalid')).toBeNull()
    expect(serviceCheck('http', 'store.hanasand.com?a=1')).toBeNull()
    expect(serviceCheck('http', null)).toBeNull()
})

test('copy requires a manageable VM and provisioning rights in the active workspace', () => {
    const vm = { can_manage: true, status: 'STOPPED', organization_id: 'org' } as VM
    const context = { organizationId: 'org', organizationName: 'Team', organizations: [{ id: 'org', role: 'admin' }],
        loading: false, unavailable: false, switching: false, serviceAccount: false }
    expect(canCopyDisk(vm, context)).toBe(true)
    expect(canCopyDisk({ ...vm, status: 'RUNNING' }, context)).toBe(true)
    for (const delta of [{ organizationId: 'other' }, { loading: true }, { switching: true }, { unavailable: true },
        { organizations: [{ id: 'org', role: 'member' }] }, { serviceAccount: true }]) {
        expect(canCopyDisk(vm, { ...context, ...delta })).toBe(false)
    }
    for (const delta of [{ instance_missing: true }, { delete_after: 'today' }, { config_image_os: 'PureDarwin' },
        { can_manage: false }, { status: 'CREATING' }, { organization_id: null }]) {
        expect(canCopyDisk({ ...vm, ...delta }, context)).toBe(false)
    }
    expect(canCopyDisk({ ...vm, organization_id: null }, { ...context, organizationId: '', organizationName: '' })).toBe(true)
})
