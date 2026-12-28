import { vmResourceOptions } from './createOptions'

export function getVmResourceAllocation(plan: string, cpu: string, memory: string, disk = '40') {
    if (plan === 'custom') return { cpu, memory: `${memory}GiB`, disk: `${disk}GiB` }
    const preset = vmResourceOptions.find(option => option.id === plan)
    return preset || vmResourceOptions[0]
}

export function getVmResourceError(plan: string, cpu: string, memory: string, disk: string, minimumMemory: number, minimumDisk: number) {
    if (plan !== 'custom') return ''
    const valid = (value: string, max: number) => /^[1-9][0-9]*$/.test(value) && Number(value) <= max
    if (!valid(cpu, 32) || !valid(memory, 128)) return 'Choose 1–32 vCPU and 1–128 GB of memory.'
    if (Number(memory) < minimumMemory) return `This setup needs at least ${minimumMemory} GB of memory.`
    if (!valid(disk, 1024) || Number(disk) < 20) return 'Choose a disk size from 20–1024 GB.'
    if (Number(disk) < minimumDisk) return `This setup needs at least ${minimumDisk} GB of disk.`
    return ''
}
