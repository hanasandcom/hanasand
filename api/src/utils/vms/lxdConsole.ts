import { StringDecoder } from 'node:string_decoder'
import WebSocket from 'ws'
import config from '#constants'
import { getLocalLxdInstance, lxdProjectPath, lxdRequest } from './lxd.ts'

export function consoleUsername(name: string) {
    // Match the account used by the VM SSH gateway; never derive it from the website user.
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(name) || ['root', 'nobody'].includes(name)) throw new Error('Invalid VM login account.')
    return name
}

export const consoleLoginScript = `set -eu
name="$1"
attempt=0
while ! getent passwd "$name" >/dev/null; do
    attempt=$((attempt + 1))
    if test "$attempt" -ge 60; then echo "VM login account is missing." >&2; exit 1; fi
    sleep 1
done
uid="$(id -u "$name")"
test "$uid" -ge 1000 && test "$uid" -lt 65534 || exit 1
# Only pass a fixed-format, server-derived socket label to the login shell.
key="\${2:-}"
if test -n "$key"; then
    case "$key" in *[!a-f0-9]*) exit 1 ;; esac
    test "\${#key}" = 32 || exit 1
    if test -x /usr/bin/tmux; then
        # Keep tmux in the controlling PTY session so resize signals reach it.
        exec runuser --login "$name" --session-command "exec /usr/bin/tmux -L hs-$key -f /dev/null new-session -A -s console \\; set-option -wq fill-character ' ' \\; set-option -wq window-size latest"
    fi
    echo "tmux is missing. This shell will end on disconnect." >&2
fi
exec runuser --login "$name"`

type ExecOperation = { metadata: { fds: Record<string, string> }; id: string }

export async function openLxdConsole(name: string, onOutput: (data: string) => void, onExit: () => void, terminalKey?: string,
    observed?: Awaited<ReturnType<typeof getLocalLxdInstance>>) {
    // Use the same live observation for power state, desktop detection and login.
    const instance = observed ?? await getLocalLxdInstance(name)
    if (instance.name !== name || instance.status !== 'Running') throw new Error('Start this VM before opening its console.')
    const username = consoleUsername(instance.config?.['user.hanasand.disk_login'] || name)
    const result = await lxdRequest<ExecOperation>(`/1.0/instances/${encodeURIComponent(name)}/exec`, {
        method: 'POST', timeout: 10000,
        body: {
            command: ['/bin/sh', '-c', consoleLoginScript, 'hanasand-console', username, terminalKey || ''],
            interactive: true,
            'wait-for-websocket': true,
            environment: { TERM: 'xterm-256color', COLORTERM: 'truecolor' },
            width: 100, height: 30,
        },
    })
    return attachConsoleChannels(result.metadata, onOutput, onExit, username)
}

// The serial console remains available while the guest agent and login shell restart.
// It is read-only here: browser input is only ever sent to the user's login shell.
export async function openLxdBootConsole(name: string, onOutput: (data: string) => void, onExit: () => void) {
    const result = await lxdRequest<ExecOperation>(`/1.0/instances/${encodeURIComponent(name)}/console`, {
        method: 'POST', timeout: 10000, body: { type: 'console', width: 100, height: 30 },
    })
    const channel = await attachConsoleChannels(result.metadata, onOutput, onExit)
    return { close: channel.close }
}

async function attachConsoleChannels(result: ExecOperation, onOutput: (data: string) => void, onExit: () => void, username?: string) {
    const operation = `/1.0/operations/${encodeURIComponent(result.id)}`
    const decoder = new StringDecoder('utf8')
    const channels: WebSocket[] = []
    let closed = false
    const close = () => {
        if (closed) return
        closed = true
        const control = channels[1]
        if (username && control?.readyState === WebSocket.OPEN) control.send(JSON.stringify({ command: 'signal', signal: 15 }))
        for (const socket of channels) { if (socket.readyState === WebSocket.CONNECTING) socket.terminate(); else socket.close() }
        void lxdRequest(operation, { method: 'DELETE' }).catch(() => {})
    }
    try {
        for (const fd of ['0', 'control']) {
            const secret = result.metadata.fds[fd]
            if (!secret) throw new Error('VM console channel unavailable.')
            const operationPath = lxdProjectPath(operation, config.lxd_project)
            const queryIndex = operationPath.indexOf('?')
            const pathname = queryIndex < 0 ? operationPath : operationPath.slice(0, queryIndex)
            const query = new URLSearchParams(queryIndex < 0 ? '' : operationPath.slice(queryIndex + 1))
            query.set('secret', secret)
            const socket = new WebSocket(`ws+unix://${config.lxd_socket_path}:${pathname}/websocket?${query.toString()}`, { handshakeTimeout: 10000 })
            channels.push(socket)
            for (const event of ['error', 'close'] as const) socket.on(event, () => { if (!closed) { close(); onExit() } })
            if (fd === '0') socket.on('message', data => onOutput(decoder.write(data as Buffer)))
        }
        await Promise.all(channels.map(socket => new Promise<void>((resolve, reject) => {
            socket.once('open', resolve)
            socket.once('error', reject)
            socket.once('close', () => reject(new Error('VM console disconnected.')))
        })))
        if (closed) throw new Error('VM console disconnected.')
        return {
            username,
            write: (data: string) => { if (channels[0].readyState === WebSocket.OPEN) channels[0].send(Buffer.from(data)) },
            resize: (cols: number, rows: number) => {
                if (channels[1].readyState === WebSocket.OPEN) channels[1].send(JSON.stringify({ command: 'window-resize', args: { width: String(cols), height: String(rows) } }))
            },
            close,
        }
    } catch (error) { close(); throw error }
}
