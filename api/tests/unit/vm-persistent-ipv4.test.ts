import { expect, mock, test } from 'bun:test'
mock.module('#constants', () => ({ default: {} }))
const { availableIpv4 } = await import('../../src/utils/vms/persistentIpv4.ts')
const network = 'lxdbr0'
const cidr = '192.0.2.1/24'
const leases = [{ address: '192.0.2.254', hwaddr: 'aa' }]
test('reservations avoid allocations from other projects, the gateway and live leases', () => {
    expect(availableIpv4(cidr, network, [{ network, addresses: '192.0.2.253/32' }], leases)).toBe('192.0.2.252')
    expect(availableIpv4(cidr, network, [], leases, 'AA')).toBe('192.0.2.254')
})
test('full and unexpected networks fail closed', () => {
    const full = Array.from({ length: 253 }, (_, i) => ({ network, addresses: '192.0.2.' + (i + 2) + '/32' }))
    expect(() => availableIpv4(cidr, network, full, [])).toThrow('No free')
    expect(() => availableIpv4('none', network, [], [])).toThrow()
})
