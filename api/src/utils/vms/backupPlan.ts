import { visibleSnapshots, type Snapshot } from './snapshotPlan.ts'

export const retentionChoices = [1, 3, 7]
export const dailyName = (scope: string, date: Date) =>
    'hs-' + scope + '-daily-' + date.toISOString().slice(0, 10).replaceAll('-', '') + '0'.repeat(16)

export function separateVolume(rootPool: string | undefined, volume?: string) {
    return !!rootPool && !!volume && /^[\w-]+\/[\w-]+$/.test(volume) && volume.split('/')[0] !== rootPool
}

export function retentionPlan(entries: Snapshot[], scope: string, today: string, keep: number) {
    const daily = visibleSnapshots(entries, scope).filter(row => row.id.startsWith('hs-' + scope + '-daily-'))
    if (!retentionChoices.includes(keep) || daily[0]?.id !== today || new Set(daily.map(r => r.id)).size !== daily.length) {
        throw Error('Cannot verify the new backup')
    }
    return daily.slice(keep).map(row => row.id)
}

function gib(value?: string) {
    return value && /^[1-9]\d{0,3}GiB$/.test(value) ? Number(value.slice(0, -3)) : null
}

export function currentSize(vm: import('./lxdDetails.ts').LxdInstance) {
    const memory = gib(vm.config?.['limits.memory'])
    const disk = gib(vm.devices?.root?.size)
    return memory && disk ? { memory, disk } : null
}

export function increase(vm: import('./lxdDetails.ts').LxdInstance, memory: number, disk: number) {
    const size = currentSize(vm)
    if (!size || !Number.isInteger(memory) || !Number.isInteger(disk)
        || memory < size.memory || memory > 128 || disk < size.disk || disk > 1024
        || (memory === size.memory && disk === size.disk)) return null
    return {
        ...(memory > size.memory ? { config: { 'limits.memory': memory + 'GiB' } } : {}),
        ...(disk > size.disk ? { devices: { root: { ...vm.devices!.root, size: disk + 'GiB' } } } : {}),
    }
}
