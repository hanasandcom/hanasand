import type { LxdInstance } from './lxdDetails.ts'

export type Bounds = { minimum: number; maximum: number }
type Reading = {
    cpu_cores: number; cpu_usage_percent: string | number | null; power_state: string
    created_at: Date; powered_on_at: Date | null
}

export function parseBounds(input: unknown): Bounds | null {
    if (!input || typeof input !== 'object') return null
    const { minimum, maximum } = input as Bounds
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum)
        || minimum < 1 || maximum > 32 || minimum >= maximum) return null
    return { minimum, maximum }
}

export function scalingInstance(vm: LxdInstance) {
    const config = vm.config || {}
    const cpu = config['limits.cpu']
    if (!vm.etag || !config['volatile.uuid'] || !/^[1-9]\d?$/.test(cpu || '') || Number(cpu) > 32
        || vm.type !== 'virtual-machine' || vm.ephemeral || vm.stateful || config['raw.qemu'] || config['raw.qemu.conf']
        || config['user.hanasand.desktop'] || config['user.hanasand.delete_after'] || config['limits.cpu.nodes']
        || config['limits.cpu.pin_strategy'] === 'auto') return null
    const identity = JSON.stringify([config['volatile.uuid'], config['volatile.uuid.generation'] || ''])
    return { identity, count: Number(cpu), running: vm.status === 'Running', boot: Date.parse(vm.last_used_at || '') }
}

// Host samples are newest first. Ignore partial windows, restarts, gaps and old allocations.
export function scalingDecision(bounds: Bounds, cpu: number, readings: Reading[], now: number, since: number) {
    if (!parseBounds(bounds) || !Number.isInteger(cpu) || cpu < bounds.minimum || cpu > bounds.maximum
        || !Number.isFinite(now) || !Number.isFinite(since) || readings.length !== 5) return null
    const usage: number[] = []
    let previous = now
    for (const sample of readings) {
        const time = sample.created_at?.getTime()
        const age = previous - time
        const value = sample.cpu_usage_percent
        if (!Number.isFinite(time) || time < since || age < (usage.length ? 30000 : 0) || age > 120000
            || sample.cpu_cores !== cpu || sample.power_state !== 'on'
            || value == null || String(value).trim() === '' || !Number.isFinite(Number(value))
            || Number(value) < 0 || Number(value) > 100) return null
        previous = time
        usage.push(Number(value))
    }
    if (readings[0].created_at.getTime() - previous < 180000) return null
    if (usage.every(n => n >= 80)) return Math.min(cpu + 1, bounds.maximum)
    if (usage.every(n => n <= 20)) return Math.max(cpu - 1, bounds.minimum)
    return cpu
}
