import { expect, test } from 'bun:test'
import { capacityPlan, canProvision, networkAddress } from '../src/app/dashboard/infrastructure/capacity'

const now = Date.UTC(2026, 11, 30)
const rows = Array.from({ length: 5 }, (_, i) => ({
    name: 'app', power_state: 'on', created_at: new Date(now - i * 60000).toISOString(),
    cpu_usage_percent: 75, cpu_cores: 4, ram_used_mb: 3900, disk_used_mb: 20480,
}) as VMMetrics)

test('capacity uses per-sample cores and independent peaks with 25% headroom', () => {
    const plan = capacityPlan([{ ...rows[0], cpu_cores: 8, ram_used_mb: 100 }, ...rows], 'app', now)
    expect(plan?.count).toBe(5)
    expect(plan?.suggested).toEqual({ cpu: '8', memory: '5', disk: '25' })
    expect(plan?.earliest).toBe(now - 240000)
    const tiny = rows.map(s => ({ ...s, cpu_usage_percent: 0, ram_used_mb: 80, disk_used_mb: 500 }))
    expect(capacityPlan(tiny, 'app', now)?.suggested).toEqual({ cpu: '1', memory: '2', disk: '20' })
})

test('stale, foreign, malformed, duplicate and inactive rows cannot create a recommendation', () => {
    const first = rows[0]
    const invalid = [
        { ...first, name: 'other' }, { ...first, power_state: 'off' as const },
        { ...first, created_at: new Date(now - 90000000).toISOString() }, { ...first, created_at: 'invalid' },
        { ...first, created_at: new Date(now + 30000).toISOString() }, { ...first, disk_used_mb: -1 },
        { ...first, cpu_usage_percent: 101 }, { ...first, ram_used_mb: NaN }, rows[1],
    ]
    expect(capacityPlan([...rows.slice(1), ...invalid], 'app', now)).toBeNull()
})

test('labels only private IPv4 ranges and treats missing addresses as unknown', () => {
    for (const ip of ['10.1.0.2', '172.16.1.4', '172.31.0.1', '192.168.2.1']) expect(networkAddress(ip)).toStartWith('Private')
    for (const ip of ['172.32.1.1', '172.15.1.1', '127.0.0.1']) expect(networkAddress(ip)).toStartWith('IPv4 ·')
    for (const ip of ['', '0.0.0.0', '10.255.256.1', '10.0.0']) expect(networkAddress(ip)).toBe('IPv4 unavailable')
})

test('provisioning requires explicit management permission and the correct workspace', () => {
    const personal = { organizationId: '', organizationName: '', organizations: [], switching: false,
        serviceAccount: false, loading: false, unavailable: false }
    const vm = { can_manage: true } as VM
    const team = { ...personal, organizationId: 'team', organizations: [{ id: 'team', role: 'admin' }] }
    const owned = { ...vm, organization_id: 'team' }
    expect(canProvision(vm, personal)).toBe(true)
    expect(canProvision(owned, personal)).toBe(false)
    expect(canProvision(vm, team)).toBe(false)
    expect(canProvision(owned, team)).toBe(true)
    expect(canProvision(owned, { ...team, organizations: [{ id: 'team', role: 'viewer' }] })).toBe(false)
    for (const state of ['switching', 'loading', 'unavailable', 'serviceAccount']) {
        expect(canProvision(vm, { ...personal, [state]: true })).toBe(false)
    }
    expect(canProvision({ ...vm, can_manage: false }, personal)).toBe(false)
    expect(canProvision({ ...vm, delete_after: 'tomorrow' }, personal)).toBe(false)
})
