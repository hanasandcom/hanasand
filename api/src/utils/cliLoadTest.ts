import { readFile } from 'node:fs/promises'
import type { JsonRule } from './jsonMonitoring.ts'

// Written only by the release host. Use the sample timestamp because snapshots
// can be cached. A crashed runner cannot extend the one-minute window.
export function matchesLoadSample(payload: unknown, limit: number, window: unknown, now = Date.now()) {
    const {start, end, devices} = window as {start:number, end:number, devices:string[]} || {}
    const host = (payload as {host?: {sampledAt:string, gpus:{id:string,usedPercent:number}[]}})?.host
    const sampled = Date.parse(host?.sampledAt || '')
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || end <= start || end-start > 60_000 ||
        !(start <= sampled && sampled <= end && sampled <= now) || now - sampled > 90_000 ||
        !Array.isArray(devices) || !devices.length || !Array.isArray(host?.gpus)) return false
    const hot = host.gpus.filter(gpu => gpu.usedPercent > limit)
    return hot.length > 0 && hot.every(gpu => !!gpu.id && devices.includes(gpu.id))
}

export async function expectedCliLoad(rule: JsonRule, payload: unknown) {
    if (rule.path !== 'host.gpus.*.usedPercent' || rule.operator !== 'gt' ||
        rule.aggregate !== 'max' || typeof rule.value !== 'number') return false
    try {
        const window = JSON.parse(await readFile('/run/hanasand-cli-load.json', 'utf8'))
        return matchesLoadSample(payload, rule.value, window)
    } catch { return false }
}
