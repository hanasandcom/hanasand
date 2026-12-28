import { runSshCommand, targetFor, type HostConsoleName } from './hostSshTransport.ts'

// One bounded, read-only sample. Missing sensors must not look like idle devices.
export const capacityCommand = `export LC_ALL=C
lscpu -p=CORE,SOCKET | awk -F, '!/^#/ {cores[$1,$2]=1; sockets[$2]=1; t++} END {print length(cores),t+0,length(sockets)}'
awk -F': ' '/^model name/ {print $2; exit}' /proc/cpuinfo
awk '/^MemTotal:/ {t=$2} /^MemAvailable:/ {a=$2} END {print t+0,a+0}' /proc/meminfo
awk '/^cpu / {print $2+$3+$4+$5+$6+$7+$8+$9,$5; exit}' /proc/stat
sleep 0.3
awk '/^cpu / {print $2+$3+$4+$5+$6+$7+$8+$9,$5; exit}' /proc/stat
timeout 3 nvidia-smi --query-gpu=name,memory.total,memory.free,utilization.gpu --format=csv,noheader,nounits 2>/dev/null || true`

export function parseCapacity(output: string) {
    const [cpu, cpuModel, memory, before, after, ...devices] = output.trim().split('\n')
    const [cores, threads, sockets] = cpu.split(' ').map(Number)
    const [total, available] = memory.split(' ').map(Number)
    const [t0, idle0] = before.split(' ').map(Number)
    const [t1, idle1] = after.split(' ').map(Number)
    if (!(threads > 0 && cores > 0 && total > 0)) throw Error('Missing host counters')
    const gpus = devices.flatMap(line => {
        const [name, size, free, utilization] = line.split(/,\s*/)
        if (!name || !(Number(size) > 0)) return []
        return [{ name, totalMiB: Number(size), freeMiB: Number(free), utilizationPercent: Number(utilization) }]
    })
    return {
        sampledAt: new Date().toISOString(), cpuModel, sockets, cores, threads,
        cpuIdlePercent: t1 > t0 ? Math.round(100 * (idle1 - idle0) / (t1 - t0)) : null,
        totalRamGiB: Math.round(total / 1048576), availableRamGiB: available ? Math.round(available / 1048576) : null,
        gpus,
    }
}

export async function hostCapacity(host: HostConsoleName) {
    return parseCapacity(await runSshCommand(targetFor(host), capacityCommand, '', { timeoutMs: 6000 }))
}
