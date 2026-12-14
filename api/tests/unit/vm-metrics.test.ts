import { describe, expect, test } from 'bun:test'
import { cpuCount, memoryBytes, metricSample, type Instance } from '../../src/utils/vms/collectMetrics.ts'
import { parseGuestRootDiskUsage } from '../../src/utils/vms/guestDiskUsage.ts'
const at = Date.parse('2026-09-12T20:00:00Z')
const vm: Instance = { name: 'cashflow', status: 'Running', last_used_at: new Date(at - 3600_000).toISOString(), expanded_config: { 'limits.cpu': '2' }, state: { cpu: { usage: 1e9 }, memory: { usage: 512 * 1048576, total: 1024 * 1048576 }, network: { eth0: { host_name: 'tap1', counters: { bytes_received: 1000, bytes_sent: 2000 } }, docker0: { counters: { bytes_received: 1e9, bytes_sent: 1e9 } } } } }
describe('VM metrics', () => {
    test('collects instance memory and power-on uptime without inventing disk metrics', () => {
        const row = metricSample(vm, at, new Map())
        expect(row).toMatchObject({ ram_used_mb: 512, ram_total_mb: 1024, disk_used_mb: null, disk_total_mb: null, uptime_seconds: 3600, power_state: 'on' })
        expect(row.cpu_usage_percent).toBeNull()
        expect(row.net_in_kbps).toBeNull()
    })
    test('uses only positive per-instance root disk measurements', () => {
        const row = metricSample({ ...vm, state: { ...vm.state, disk: { root: { usage: 60 * 1048576, total: 100 * 1048576 } } } }, at, new Map())
        expect(row).toMatchObject({ disk_used_mb: 60, disk_total_mb: 100 })
        const unavailableUsage = metricSample({ ...vm, state: { ...vm.state, disk: { root: { usage: 0, total: 4 * 1024 ** 3 } } } }, at, new Map())
        expect(unavailableUsage).toMatchObject({ disk_used_mb: null, disk_total_mb: 4096 })
        const configuredCapacity = metricSample({
            ...vm,
            expanded_devices: { root: { type: 'disk', path: '/', size: '4GiB' } },
            state: { ...vm.state, disk: { root: { usage: 0, total: 0 } } },
        }, at, new Map())
        expect(configuredCapacity).toMatchObject({ disk_used_mb: null, disk_total_mb: 4096 })
        const configuredCapacityWithUsage = metricSample({
            ...vm,
            expanded_devices: { root: { type: 'disk', path: '/', size: '4GiB' } },
            state: { ...vm.state, disk: { root: { usage: 1024 ** 3, total: 0 } } },
        }, at, new Map())
        expect(configuredCapacityWithUsage).toMatchObject({ disk_used_mb: 1024, disk_total_mb: 4096 })
        const unavailable = metricSample({ ...vm, state: { ...vm.state, disk: { root: { usage: 0, total: 0 } } } }, at, new Map())
        expect(unavailable).toMatchObject({ disk_used_mb: null, disk_total_mb: null })
    })
    test('uses the guest root filesystem measurement when LXD reports zero usage', () => {
        const instance = {
            ...vm,
            type: 'virtual-machine',
            expanded_devices: { root: { type: 'disk', path: '/', size: '4GiB' } },
            state: { ...vm.state, disk: { root: { usage: 0, total: 0 } } },
        }
        expect(metricSample(instance, at, new Map(), 1_836_478_464)).toMatchObject({ disk_used_mb: 1751, disk_total_mb: 4096 })
        expect(metricSample(instance, at, new Map(), 0).disk_used_mb).toBe(0)
        expect(parseGuestRootDiskUsage('Filesystem 1-blocks Used Available Capacity Mounted on\n/dev/sda1 3045871616 1836478464 1192615936 61% /')).toBe(1_836_478_464)
        expect(parseGuestRootDiskUsage('Filesystem 1-blocks Used Available Capacity Mounted on\n/dev/sda1 3045871616 0 3045871616 0% /')).toBe(0)
        expect(parseGuestRootDiskUsage('Filesystem 1-blocks Used Available Capacity Mounted on\n/dev/sda1 100 120 0 120% /')).toBeNull()
    })
    test('calculates per-core CPU and external NIC rates between collections', () => {
        const history = new Map()
        metricSample(vm, at, history)
        const next = structuredClone(vm)
        next.state!.cpu!.usage = 61e9
        next.state!.network!.eth0.counters = { bytes_received: 61000, bytes_sent: 122000 }
        const row = metricSample(next, at + 60_000, history)
        expect(row.cpu_usage_percent).toBe(50)
        expect(row.net_in_kbps).toBe(8)
        expect(row.net_out_kbps).toBe(16)
    })
    test('separates counter history for every VM', () => {
        const history = new Map()
        metricSample(vm, at, history)
        expect(metricSample({ ...vm, name: 'another-vm' }, at + 60000, history).cpu_usage_percent).toBeNull()
        expect(history.size).toBe(2)
    })
    test('restarts, counter resets and old samples do not invent rates', () => {
        for (const next of [{ ...vm, last_used_at: new Date(at).toISOString() }, { ...vm, state: { ...vm.state, cpu: { usage: 0 } } }]) {
            const history = new Map()
            metricSample(vm, at, history)
            expect(metricSample(next, at + 60000, history).cpu_usage_percent).toBeNull()
        }
        const history = new Map()
        metricSample(vm, at, history)
        expect(metricSample(vm, at + 181000, history).cpu_usage_percent).toBeNull()
    })
    test('stopped VMs report off and zero active usage', () => {
        expect(metricSample({ ...vm, status: 'Stopped' }, at, new Map())).toMatchObject({ power_state: 'off', cpu_usage_percent: 0, net_in_kbps: 0, ram_used_mb: 0, uptime_seconds: 0, disk_used_mb: null })
    })
    test('missing counters and disk measurements remain unavailable', () => {
        const row = metricSample({ name: 'no-agent', status: 'Running' }, at, new Map())
        expect(row.ram_used_mb).toBeNull()
        expect(row.disk_used_mb).toBeNull()
        expect(row.uptime_seconds).toBeNull()
    })
    test('retains configured memory capacity for stopped VMs', () => {
        expect(memoryBytes('1GiB')).toBe(1073741824)
        expect(memoryBytes('2GB')).toBe(2000000000)
        expect(memoryBytes('25%')).toBeNull()
        expect(metricSample({ ...vm, status: 'Stopped', expanded_config: { 'limits.memory': '1GiB' }, state: { memory: { total: 0 } } }, at, new Map()).ram_total_mb).toBe(1024)
    })
    test('counts pinning ranges without duplicate CPUs', () => {
        expect(cpuCount('4')).toBe(4)
        expect(cpuCount('0-2,2,5')).toBe(4)
        expect(cpuCount('bad')).toBeNull()
    })
})
