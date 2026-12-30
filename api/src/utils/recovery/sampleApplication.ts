import { digest, fleetScript, parseFleet } from './fleet.ts'
import { parseTelemetry, safePath } from '../telemetry/model.ts'
import config from '#constants'
import { physicalName } from '../vms/nginxInstances.ts'
import { getLocalLxdInstance, lxdProjectPath, lxdRequest, waitForLxdOperation } from '../vms/lxd.ts'
import { parseStats, statsScript } from './applicationStats.ts'

type Exec = { status: string, metadata: { return: number, output?: Record<string, string> } }

export const sampleApplication = (vm: string, service: string, port: string) =>
    read(vm, service, port, [], text => parseStats(text))

export function readTelemetry(vm: string, service: string, port: string, path: string) {
    if (!safePath(path)) throw Error('Invalid health endpoint')
    return read(vm, service, port, [path], parseTelemetry)
}

export function readFleet(vm: string, service: string, port: string, owner: string) {
    return read(vm,service,port,[],parseFleet,owner)
}

async function read<T>(vm: string, service: string, port: string, args: string[], parse: (text: string) => T, owner?: string) {
    if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(vm) || !/^[a-z0-9-]{1,48}$/.test(service)
        || !/^[1-9]\d{0,4}$/.test(port) || Number(port) > 65535) throw Error('Bad target')
    const machine = await getLocalLxdInstance(vm)
    const identity = machine.config?.['volatile.uuid']
    if (!identity || machine.status !== 'Running' || machine.type !== 'virtual-machine'
        || machine.config?.['user.hanasand.delete_after']) throw Error('Instance unavailable')
    if (owner) {
        if (machine.ephemeral || machine.config?.['user.hanasand.transfer']) throw Error('Instance unavailable')
        args = [digest(owner,vm,service,identity).slice(0,40),
            digest(owner,vm,identity,service,'postgres'),digest(owner,vm,identity,service,'redis')]
    }
    const base = '/1.0/instances/' + encodeURIComponent(vm)
    // LXD returns log URLs for the physical guest even when exec used an assigned pool alias.
    const outputBase = '/1.0/instances/' + encodeURIComponent(await physicalName(vm))
    const started = await lxdRequest(base + '/exec', { method: 'POST', timeout: 10000, body: {
        command: ['/usr/bin/timeout', '15', '/usr/bin/python3', '-I', '-c', owner ? fleetScript : statsScript, vm, service, port, ...args],
        'record-output': true, 'wait-for-websocket': false, interactive: false,
    } })
    const result = await waitForLxdOperation<Exec>(started.operation, 20)
    const outputs = result?.metadata.metadata?.output || {}
    const valid = (path: string) => path.startsWith(outputBase + '/logs/exec-output/') && /^[\w.-]+$/.test(path.split('/').pop() || '')
        && !path.includes('..') && path.split('/').length === 7
    try {
        const path = outputs['1']
        if (!path || !valid(path) || result?.metadata.status !== 'Success' || result.metadata.metadata.return !== 0) {
            throw Error('No matching Compose container')
        }
        const response = await fetch('http://localhost' + lxdProjectPath(path, config.lxd_project), {
            unix: config.lxd_socket_path, signal: AbortSignal.timeout(5000),
        } as RequestInit & { unix: string })
        if (!response.ok) throw Error('Missing health result')
        if (!response.body) throw Error('Empty guest result')
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let text = ''
        for (;;) {
            const { done, value } = await reader.read()
            if (done) return parse(text + decoder.decode())
            text += decoder.decode(value, { stream: true })
            if (text.length > 8192) {
                await reader.cancel()
                throw Error('Oversized result')
            }
        }
    } finally {
        for (const path of Object.values(outputs)) {
            if (valid(path)) await lxdRequest(path, { method: 'DELETE', timeout: 5000 }).catch(() => {})
        }
    }
}
