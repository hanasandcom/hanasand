import { Cpu, MemoryStick } from 'lucide-react'

function tierColor(amount: number, resource: 'cpu' | 'memory') {
    const tiers = resource === 'cpu'
        ? ['#42ae62', '#4594e8', '#c5a927', '#dc7d2c', '#cf4b54', '#975acb']
        : ['#78d28e', '#77b8f3', '#ead66b', '#f3ae6c', '#e88389', '#bf98e9']
    if (amount <= 3) return tiers[0]
    if (amount <= 7) return tiers[1]
    if (amount <= 15) return tiers[2]
    if (amount <= 32) return tiers[3]
    if (amount <= 63) return tiers[4]
    return tiers[5]
}

function memoryGiB(value: string | null | undefined) {
    const amount = Number.parseFloat(value || '')
    if (!Number.isFinite(amount)) return 0
    const unit = (value || '').replace(/[\d.\s]/g, '').toLowerCase()
    if (unit.startsWith('t')) return amount * 1024
    if (unit.startsWith('m')) return amount / 1024
    if (unit.startsWith('k')) return amount / (1024 * 1024)
    if (unit.startsWith('b') && !unit.startsWith('g')) return amount / (1024 ** 3)
    return amount
}

export default function VmResourcePills({ cpu, memory }: { cpu?: string, memory?: string }) {
    const count = cpu && /^\d+(,\d+)+$/.test(cpu) ? cpu.split(',').length : cpu
    const cpuColor = tierColor(Number(count || 0), 'cpu')
    const size = memoryGiB(memory)
    const memoryColor = tierColor(size, 'memory')
    const pill = (color: string) => ({ color, backgroundColor: color + '20', borderColor: color + '55' })
    const chip = 'inline-flex items-center gap-1 rounded-lg border px-1.5 py-0.5 text-[11px] font-medium tabular-nums'
    const icon = 'size-3 shrink-0'
    return <span className='inline-flex shrink-0 gap-1'>
        <span className={chip} style={pill(cpuColor)} title={cpu}>
            <Cpu className={icon} />{count ? `${count} CPU` : 'CPU —'}
        </span>
        <span className={chip} style={pill(memoryColor)} title={memory || 'Memory'}>
            <MemoryStick className={icon} />{size && !memory?.includes('%') ? size + 'GB' : memory || 'RAM —'}
        </span>
    </span>
}
