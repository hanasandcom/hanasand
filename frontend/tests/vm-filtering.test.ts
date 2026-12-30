import { strict as assert } from 'node:assert'
import test from 'node:test'
import { defaultVmFilters, filterVms } from '../src/utils/vms/filterVms'

const vms = [
    { name: 'api-prod', status: 'RUNNING', limits_cpu: '4', limits_memory: '4GiB', access_users: ['mira', 'jo'] },
    { name: 'docs-preview', status: 'stopped', limits_cpu: '1', limits_memory: '1024MB', access_users: [] },
    { name: 'old-worker', status: 'stopped', limits_cpu: '2', limits_memory: '8GB', access_users: ['jo'], deleted_at: '2026-10-18T10:00:00Z' },
] as unknown as VM[]

test('VM filters combine name, CPU, memory, exact editor, deletion and power state', () => {
    assert.deepEqual(filterVms(vms, { ...defaultVmFilters, name: 'PROD', cpu: '4' }).map(vm => vm.name), ['api-prod'])
    assert.deepEqual(filterVms(vms, { ...defaultVmFilters, memory: '4', editors: 'jo' }).map(vm => vm.name), ['api-prod', 'old-worker'])
    assert.deepEqual(filterVms(vms, { ...defaultVmFilters, lifecycle: 'scheduled' }).map(vm => vm.name), ['old-worker'])
    assert.deepEqual(filterVms(vms, { ...defaultVmFilters, status: 'running' }).map(vm => vm.name), ['api-prod'])
})

test('VM filters treat missing and malformed resource values as below selected minimums', () => {
    const incomplete = [{ name: 'pending', limits_cpu: '', limits_memory: 'unknown', access_users: [] }] as unknown as VM[]
    assert.deepEqual(filterVms(incomplete, { ...defaultVmFilters, cpu: '1' }), [])
    assert.deepEqual(filterVms(incomplete, { ...defaultVmFilters, memory: '1' }), [])
    assert.deepEqual(filterVms(incomplete, { ...defaultVmFilters, name: ' ' }), incomplete)
})

test('VM disk resource filters use latest accessible disk totals and exclude missing metrics', () => {
    const diskTotalsMb = new Map<string, number | null>([
        ['api-prod', 40 * 1024],
        ['docs-preview', 20 * 1024],
        ['old-worker', null],
    ])

    assert.deepEqual(filterVms(vms, { ...defaultVmFilters, disk: '20' }, diskTotalsMb).map(vm => vm.name), ['api-prod', 'docs-preview'])
    assert.deepEqual(filterVms(vms, { ...defaultVmFilters, disk: '40' }, diskTotalsMb).map(vm => vm.name), ['api-prod'])
    assert.deepEqual(filterVms(vms, { ...defaultVmFilters, disk: '20' }, new Map([['api-prod', 40 * 1024], ['docs-preview', Number.NaN]])).map(vm => vm.name), ['api-prod'])
    assert.deepEqual(filterVms(vms, { ...defaultVmFilters, disk: '10' }).map(vm => vm.name), [])
})

test('inventory search matches row metadata and combines with status', () => {
    const rows = [{ name: 'one', owner: 'Sindre', organization_name: 'Finance', status: 'RUNNING',
        device_eth0_ipv4_address: '10.119.85.16', device_eth0_ipv6_address: 'fe80::abc' },
    { name: 'two', created_by: 'Sindre', status: 'STOPPED' }] as unknown as VM[]
    for (const name of [' FINANCE ', '10.119', 'FE80::A', 'sind']) {
        assert.deepEqual(filterVms(rows, { ...defaultVmFilters, name, status: 'running' }), [rows[0]])
    }
    assert.deepEqual(filterVms(rows, { ...defaultVmFilters, name: 'sind' }), rows)
})

test('host handoff filters to virtual machines placed on the selected host', () => {
    const rows = [
        { name: 'api-prod', primary_host: 'Inspur', status: 'RUNNING' },
        { name: 'worker', primary_host: 'ovhcloud', status: 'RUNNING' },
        { name: 'unplaced', primary_host: null, status: 'STOPPED' },
    ] as unknown as VM[]
    assert.deepEqual(filterVms(rows, { ...defaultVmFilters, name: 'inspur' }).map(vm => vm.name), ['api-prod'])
})
