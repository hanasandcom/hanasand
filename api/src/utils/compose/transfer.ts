import { randomUUID } from 'node:crypto'
import config from '#constants'
import type { Command } from './policy.ts'

// No values in guest process arguments, audit events, or operation metadata.
// The guest unlinks the private input before parsing. DELETE also covers a failed exec.
export async function withInput<T>(base: string, input: Command, run: (publicInput: object) => Promise<T>) {
    if (!('variables' in input)) return run(input)
    const { variables, ...rest } = input
    if (!variables?.length) return run(rest)
    const file = '/run/hanasand-' + randomUUID() + '.json'
    const url = 'http://localhost' + base + '/files?path=' + encodeURIComponent(file)
    const send = (method: string, body?: string) => fetch(url, {
        unix: config.lxd_socket_path, method, redirect: 'error', signal: AbortSignal.timeout(8000),
        headers: { 'X-LXD-mode': '0600', 'X-LXD-uid': '0', 'X-LXD-gid': '0', 'Content-Type': 'application/octet-stream' },
        body,
    } as RequestInit & { unix: string })
    try {
        const response = await send('POST', JSON.stringify(variables))
        if (!response.ok) throw Error('Private transfer failed')
        return await run({ ...rest, file })
    } finally {
        await send('DELETE').catch(() => undefined)
    }
}
