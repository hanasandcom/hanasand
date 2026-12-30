import { withInput } from './transfer.ts'
import { createHash } from 'node:crypto'
import config from '#constants'
import { getLocalLxdInstance, lxdProjectPath, lxdRequest, waitForLxdOperation } from '#utils/vms/lxd.ts'
import { physicalName, reserveName } from '#utils/vms/nginxInstances.ts'
import { warmReserve } from '#utils/vms/warmReserve.ts'
import { guest } from './guest.ts'
import { reading, type Command, type Target } from './policy.ts'

type Result = { status: string, metadata: { return: number, output?: Record<string, string> } }

export async function execute(target: Target, owner: string, command: Command) {
    const { vm, service } = target
    if (config.lxd_project || config.vm_host_id === 'staging-disabled' || reserveName.test(vm) || warmReserve.test(vm)
        || await physicalName(vm) !== vm) throw Error('Unsupported host or VM')
    const instance = await getLocalLxdInstance(vm)
    const uuid = instance.config?.['volatile.uuid']
    if (!uuid || instance.type !== 'virtual-machine' || instance.status !== 'Running' || instance.ephemeral
        || instance.config?.['user.hanasand.delete_after'] || instance.config?.['user.hanasand.transfer']) throw Error('VM unavailable')
    const scope = createHash('sha256').update(JSON.stringify([owner, vm, service, uuid])).digest('hex').slice(0,40)
    const databaseScopes = Object.fromEntries(['postgres','redis'].map(engine => [engine,
        createHash('sha256').update(JSON.stringify([owner,vm,uuid,service,engine])).digest('hex')]))
    const base = '/1.0/instances/' + encodeURIComponent(vm)
    const seconds = command.action === 'inspect' ? 14 : command.action === 'advance' ? 510 : 180
    return withInput(base, command, payload => invoke(base, seconds, target, scope, { ...payload, databaseScopes }))
}

async function invoke(base: string, seconds: number, target: Target, scope: string, payload: object) {
    const started = await lxdRequest(base + '/exec', { method: 'POST', timeout: 10000, body: {
        command: ['/usr/bin/timeout','-k','5',String(seconds),'/usr/bin/python3','-I','-c',guest,
            JSON.stringify(target),JSON.stringify(payload),JSON.stringify(scope)],
        'record-output': true, 'wait-for-websocket': false, interactive: false,
    } })
    if (!started.operation) throw Error('Missing operation')
    const result = await waitForLxdOperation<Result>(started.operation, seconds + 15)
    const outputs = result?.metadata.metadata?.output || {}
    const prefix = base + '/logs/exec-output/'
    const valid = (url: string) => typeof url === 'string' && url.startsWith(prefix)
        && /^[\w.-]+$/.test(url.slice(prefix.length)) && !url.includes('..')
    try {
        const path = outputs['1']
        if (!valid(path) || result?.metadata.status !== 'Success' || result.metadata.metadata.return !== 0) {
            throw Error('Guest could not verify the deployment')
        }
        const response = await fetch('http://localhost' + lxdProjectPath(path, config.lxd_project), {
            unix: config.lxd_socket_path, signal: AbortSignal.timeout(5000), redirect: 'error',
        } as RequestInit & { unix: string })
        if (!response.ok) throw Error('No output')
        const text = await response.text()
        if (text.length > 4096) throw Error('Oversized receipt')
        return reading(text)
    } finally {
        for (const path of Object.values(outputs)) {
            if (valid(path)) await lxdRequest(path, { method: 'DELETE', timeout: 5000 }).catch(() => {})
        }
    }
}
