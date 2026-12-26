import { isIPv4 } from 'node:net'
import config from '#constants'
import type { LxdInstance } from './lxdDetails.ts'
import { requestLxdJson, type LxdRequestOptions } from './lxdTransport.ts'
import { waitForLxdOperation } from './lxdOperations.ts'

type Allocation = { network: string; addresses: string }
type Lease = { hwaddr: string; address: string }

export function availableIpv4(cidr: string, network: string, allocations: Allocation[], leases: Lease[], mac?: string) {
    const [gateway, bits] = cidr.split('/')
    if (!isIPv4(gateway) || bits !== '24') throw new Error('Expected an Inspur /24 VM bridge.')
    const prefix = gateway.slice(0, gateway.lastIndexOf('.') + 1)
    const used = new Set([gateway, ...allocations.filter(a => a.network === network).map(a => a.addresses.split('/')[0])])
    const own = leases.find(l => mac && l.hwaddr?.toLowerCase() === mac.toLowerCase() && isIPv4(l.address) && l.address.startsWith(prefix))
    if (own && !leases.some(l => l.address === own.address && l.hwaddr !== own.hwaddr)) return own.address
    for (const lease of leases) used.add(lease.address)
    for (let i = 254; i > 0; i--) if (!used.has(prefix + i)) return prefix + i
    throw new Error('No free IPv4 address on the VM network.')
}

async function request<T>(path: string, options?: LxdRequestOptions) {
    const result = await requestLxdJson<T>(config.lxd_socket_path, path, { timeout: 10000, ...options })
    if (result.error || result.status_code >= 400) throw new Error(result.error || 'LXD network request failed.')
    return result
}

// Lock only the NIC update, never the image copy or boot. Use the physical
// instance name here so unclaimed pool guests also get reservations.
export async function reserveIpv4(vm: LxdInstance) {
    const nic = vm.expanded_devices?.eth0 || vm.devices?.eth0
    if (config.vm_host_id !== 'inspur' || config.lxd_project || nic?.network !== 'lxdbr0' || nic['ipv4.address']) return false
    const { withDatabaseAdvisoryLock } = await import('#db')
    return withDatabaseAdvisoryLock('vm-ipv4:inspur:lxdbr0', async () => {
        const path = '/1.0/instances/' + encodeURIComponent(vm.name)
        const current = await request<LxdInstance>(path)
        const instance = current.metadata
        const device = instance.expanded_devices?.eth0
        if (!current.etag || !vm.config?.['volatile.uuid'] || instance.config?.['volatile.uuid'] !== vm.config?.['volatile.uuid']
            || device?.network !== nic.network) throw new Error('VM changed before IPv4 reservation.')
        if (device['ipv4.address']) return false
        const [bridge, allocations, leases] = await Promise.all([
            request<{ config: Record<string, string> }>('/1.0/networks/lxdbr0'),
            request<Allocation[]>('/1.0/network-allocations'),
            request<Lease[]>('/1.0/networks/lxdbr0/leases'),
        ])
        const ip = availableIpv4(bridge.metadata.config['ipv4.address'], nic.network, allocations.metadata,
            leases.metadata, device.hwaddr || instance.config?.['volatile.eth0.hwaddr'])
        const result = await request(path, { method: 'PATCH', ifMatch: current.etag,
            body: { devices: { ...instance.devices, eth0: { ...device, 'ipv4.address': ip } } } })
        await waitForLxdOperation(request, result.operation, 30)
        const updated = (await request<LxdInstance>(path)).metadata
        if (updated.expanded_devices?.eth0?.['ipv4.address'] !== ip) throw new Error('IPv4 reservation was not persisted.')
        return true
    })
}
