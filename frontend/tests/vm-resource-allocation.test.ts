import { expect, test } from 'bun:test'
import { getVmResourceAllocation, getVmResourceError } from '../src/utils/vms/resourceAllocation'

test('resource presets forward their configured CPU, memory, and disk values', () => {
    expect(getVmResourceAllocation('small', '2', '4')).toMatchObject({ cpu: '1', memory: '2GiB', disk: '10GiB' })
    expect(getVmResourceAllocation('standard', '2', '4')).toMatchObject({ cpu: '2', memory: '4GiB', disk: '20GiB' })
    expect(getVmResourceAllocation('large', '2', '4')).toMatchObject({ cpu: '4', memory: '8GiB', disk: '40GiB' })
})

test('custom resources support valid values through the requested maximum', () => {
    expect(getVmResourceAllocation('custom', '32', '128', '1024')).toEqual({ cpu: '32', memory: '128GiB', disk: '1024GiB' })
    expect(getVmResourceAllocation('custom', '2', '4', '20')).toEqual({ cpu: '2', memory: '4GiB', disk: '20GiB' })
    expect(getVmResourceError('custom', '1', '1', '20', 1, 20)).toBe('')
    expect(getVmResourceError('custom', '3', '16', '40', 4, 20)).toBe('')
    expect(getVmResourceError('custom', '32', '128', '1024', 8, 40)).toBe('')
})

test('custom resources reject values outside limits and allocations too small for the selected setup', () => {
    expect(getVmResourceError('custom', '0', '4', '40', 1, 20)).not.toBe('')
    expect(getVmResourceError('custom', '33', '4', '40', 1, 20)).not.toBe('')
    expect(getVmResourceError('custom', '2', '0', '40', 1, 20)).not.toBe('')
    expect(getVmResourceError('custom', '2', '129', '40', 1, 20)).not.toBe('')
    expect(getVmResourceError('custom', '2', '4', '19', 1, 20)).not.toBe('')
    expect(getVmResourceError('custom', '2', '4', '1025', 1, 20)).not.toBe('')
    expect(getVmResourceError('custom', '2', '4', '20', 8, 20)).toContain('at least 8 GB')
    expect(getVmResourceError('custom', '2', '4', '20', 1, 40)).toContain('at least 40 GB of disk')
})
