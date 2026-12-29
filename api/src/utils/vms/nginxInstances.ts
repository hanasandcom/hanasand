import config from '#constants'
import type { LxdInstance } from './lxdDetails.ts'
import { requestLxdJson } from './lxdTransport.ts'

export const poolKey = 'user.hanasand.nginx_pool'
export const claimKey = 'user.hanasand.claimed_name'
export const reserveName = /^warmv-[a-z0-9]{6}$/i
export const poolPath = '/1.0/instances?recursion=1&filter=name%20eq%20%5Ewarmv-.*'

export function publicInstances<T extends { name?: string, config?: Record<string, string> }>(items: T[]): T[] {
    return items.flatMap(item => {
        if (!item.name || !reserveName.test(item.name) || !item.config?.[poolKey]) return [item]
        const name = item.config[claimKey]
        return name && item.config[poolKey] === 'assigned' ? [{ ...item, name }] : []
    })
}

export async function poolInventory() {
    const response = await requestLxdJson<LxdInstance[]>(config.lxd_socket_path, poolPath, { timeout: 3000 })
    if (!Array.isArray(response.metadata)) throw new Error('Cannot read Nginx reserves.')
    return response.metadata.filter(vm => reserveName.test(vm.name) && vm.config?.[poolKey])
}

// LXD cannot rename a running guest. Never reuse an assigned physical ID.
// Cache only briefly so other API processes discover new assignments too.
let lookup: { until: number, entries: Promise<LxdInstance[]> } | undefined
let recent: { until: number, name: string, guest: LxdInstance } | undefined
export function clearPoolLookup() { lookup = recent = undefined }

// An acknowledged assignment is authoritative. The subsequent details write
// need not scan the entire host again just to rediscover that same mapping.
export function rememberAssignment(vm: LxdInstance, name: string) {
    clearPoolLookup()
    recent = { name, until: Date.now() + 1000, guest: {
        ...vm, config: { ...vm.config, [poolKey]: 'assigned', [claimKey]: name },
    } }
}

async function poolClaim(name: string) {
    if (config.lxd_project || !process.env.VM_NGINX_POOL_SIZE) return
    if (reserveName.test(name)) throw new Error('Reserved VM name.')
    if (recent?.name === name && recent.until > Date.now()) return recent.guest
    if (!lookup || lookup.until <= Date.now()) lookup = { until: Date.now() + 1000, entries: poolInventory() }
    const items = await lookup.entries
    return items.find(vm => vm.config?.[claimKey] === name)
}

export async function poolAssignmentPending(name: string) {
    const cached = lookup
    const claim = await poolClaim(name)
    if (claim) return claim.config?.[poolKey] === 'assigning'
    // Another worker may have assigned this login since our last inventory.
    // Refresh once, without mapping a spare or hiding a same-named ordinary VM.
    if (cached && cached === lookup && /^sandbox-[a-f0-9]{6}$/.test(name)
        && (await cached.entries).some(vm => vm.config?.['user.hanasand.prepared_login'] === name && !vm.config[claimKey])) {
        if (cached === lookup) clearPoolLookup()
        return (await poolClaim(name))?.config?.[poolKey] === 'assigning'
    }
    return false
}

export async function physicalName(name: string) {
    const vm = await poolClaim(name)
    return vm?.config?.[poolKey] === 'assigned' ? vm.name : name
}

export async function resolveInstancePath(path: string) {
    const match = /^\/1\.0\/instances\/([^/?]+)(.*)$/.exec(path)
    if (!match || match[2].startsWith('/logs/exec-output/')) return path
    return '/1.0/instances/' + encodeURIComponent(await physicalName(decodeURIComponent(match[1]))) + match[2]
}
