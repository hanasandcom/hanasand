import { isIPv4, isIPv6 } from 'node:net'
import type { LxdInstance } from './lxdDetails.ts'

type Lease = { hwaddr?: string; address?: string }
const cache = new Map<string, { until: number; leases: Promise<Lease[]> }>()

export async function networkLease(instance: Partial<LxdInstance>, load: (path: string) => Promise<Lease[]>) {
    const nic = instance.expanded_devices?.eth0 || instance.devices?.eth0
    const mac = (nic?.hwaddr || instance.config?.['volatile.eth0.hwaddr'])?.toLowerCase()
    const assigned = nic?.['ipv4.address']
    if (assigned && isIPv4(assigned)) return { ipv4: assigned }
    if (!mac || !nic?.network) return {}
    let entry = cache.get(nic.network)
    if (!entry || entry.until < Date.now()) {
        entry = { until: Date.now() + 5000, leases: load('/1.0/networks/' + encodeURIComponent(nic.network) + '/leases').catch(() => []) }
        if (cache.size >= 128) cache.delete(cache.keys().next().value!)
        cache.set(nic.network, entry)
    }
    const addresses = (await entry.leases).filter(row => row.hwaddr?.toLowerCase() === mac).map(row => row.address || '')
    return { ipv4: addresses.find(isIPv4), ipv6: addresses.find(ip => isIPv6(ip) && !/^fe[89ab]/i.test(ip)) }
}
