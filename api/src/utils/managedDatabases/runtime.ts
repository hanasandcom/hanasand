import config from '#constants'
import { physicalName } from '../vms/nginxInstances.ts'
import { getLocalLxdInstance, lxdProjectPath, lxdRequest, waitForLxdOperation } from '../vms/lxd.ts'
import { databaseGuest } from './guest.ts'
import { parseStatus, type Intent } from './policy.ts'

type Exec = { status: string, metadata: { return: number, output?: Record<string, string> } }

export async function identity(vm: string) {
    const machine = await getLocalLxdInstance(vm)
    const identity = machine.config?.['volatile.uuid']
    if (!identity || machine.status !== 'Running' || machine.type !== 'virtual-machine'
        || machine.config?.['user.hanasand.delete_after']) throw Error('Instance unavailable')
    return identity
}

export async function execute(vm: string, scope: string, op: Intent) {
    const base = '/1.0/instances/' + encodeURIComponent(vm)
    // LXD returns log URLs for the physical guest even when exec used an assigned pool alias.
    const outputBase = '/1.0/instances/' + encodeURIComponent(await physicalName(vm))
    const started = await lxdRequest(base + '/exec', { method: 'POST', timeout: 10000, body: {
        command: ['/usr/bin/timeout', '-k','30','120', '/usr/bin/python3', '-I', '-c', databaseGuest, op.network, scope, op.engine, op.action, op.snapshot],
        'record-output': true, 'wait-for-websocket': false, interactive: false,
    } })
    const result = await waitForLxdOperation<Exec>(started.operation, 155)
    const outputs = result?.metadata.metadata?.output || {}
    const valid = (path: string) => path.startsWith(outputBase + '/logs/exec-output/') && /^[\w.-]+$/.test(path.split('/').pop() || '')
        && !path.includes('..') && path.split('/').length === 7
    try {
        const path = outputs['1']
        if (!path || !valid(path) || result?.metadata.status !== 'Success' || result.metadata.metadata.return !== 0) {
            throw Error('Database unavailable')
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
            if (done) return parseStatus(text + decoder.decode())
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

export async function readPassword(vm: string, op: Intent) {
    if (op.action!=='reveal') throw Error()
    const path='/1.0/instances/'+encodeURIComponent(await physicalName(vm))+'/files?path='+
        encodeURIComponent('/var/lib/'+op.network+'/'+op.engine+'/password')
    const response=await fetch('http://localhost'+lxdProjectPath(path,config.lxd_project),{
        unix:config.lxd_socket_path,signal:AbortSignal.timeout(5000),
    } as RequestInit & {unix: string})
    if (!response.ok || !response.body) throw Error()
    const reader=response.body.getReader()
    const decoder=new TextDecoder()
    let result=''
    try {
        while (result.length<=64) {
            const chunk=await reader.read()
            if (chunk.done) {
                if (/^[0-9a-f]{64}$/.test(result)) return result
                throw Error()
            }
            result+=decoder.decode(chunk.value)
        }
        throw Error()
    } finally { await reader.cancel() }
}
