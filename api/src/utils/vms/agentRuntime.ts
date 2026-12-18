import run from '#db'
import { runSshCommand, targetFor } from '#utils/hostSshTransport.ts'
import { buildRuntimeProbe, parseRuntimeProbe } from './agentRuntimeProbe.ts'

type Vm = { name: string; primary_host: string }

export async function readShutdownQueue(name: string) {
    try {
        const result = await run('SELECT "time" FROM vm_shutdown WHERE name = $1 LIMIT 1', [name])
        if (!result.rows.length) return { shutdownSchedule: 'none', shutdownAt: null }
        const time = result.rows[0].time
        if (time instanceof Date || typeof time === 'string') {
            return { shutdownSchedule: 'queued', shutdownAt: new Date(time).toISOString() }
        }
    } catch { /* A missing queue lookup is different from an empty queue. */ }
    return { shutdownSchedule: 'unavailable', shutdownAt: null }
}

async function inspectWorkloads(vm: Vm, manage: boolean) {
    const host = vm.primary_host === 'ovhcloud' ? 'ovh' : vm.primary_host
    if (host !== 'ovh' && host !== 'inspur') throw new Error('Unknown VM host.')
    const output = await runSshCommand(targetFor(host), 'python3 -', buildRuntimeProbe(vm.name, manage), {
        timeoutMs: 16_000, maxOutputBytes: 32_768,
    })
    return parseRuntimeProbe(output, manage)
}

async function configuredRoutes(name: string) {
    const result = await run('SELECT id, name, route_type, guest_port, public_port FROM vm_public_ports WHERE vm_name = $1 ORDER BY created_at', [name])
    return result.rows.map((row: Record<string, unknown>) => ({
        id: String(row.id), name: String(row.name), type: String(row.route_type), port: Number(row.guest_port),
        ...(row.public_port == null ? {} : { publicPort: Number(row.public_port) }),
        hostname: `${String(row.name)}.hanasand.com`,
    }))
}

export async function inspectAgentVmRuntime(vm: Vm, manage: boolean) {
    const [runtime, routes, schedule] = await Promise.all([
        inspectWorkloads(vm, manage).catch(() => ({ runtimeStatus: 'unavailable', services: null, idlePolicy: null, diagnostics: null })),
        configuredRoutes(vm.name).catch(() => null),
        readShutdownQueue(vm.name),
    ])
    return { ...runtime, ...schedule, configuredRoutes: routes, checkedAt: new Date().toISOString() }
}
