import { randomUUID } from 'node:crypto'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { openMachineStream, targetFor, type HostConsoleName } from '#utils/hostSshTransport.ts'
import { sessionLauncher } from './machineScript.ts'

type Receipt = { output: string, exitCode: number, truncated: boolean, timedOut: boolean }
type Session = { owner: string, run: (command: string) => Promise<Receipt> }
const active = new Map<string, Session>()
const starting = new Set<string>()

// Keep the shell's stdin exclusively for framing. A program reading stdin must
// never consume the next instruction. Combine stderr before writing the marker.
export function persistentShell(child: ChildProcessWithoutNullStreams, ended: () => void) {
    let closed = false
    let waiting: { marker: string, resolve: (result: Receipt) => void, reject: (error: Error) => void } | undefined
    let output = ''
    let truncated = false
    const close = () => {
        if (closed) return
        closed = true
        clearTimeout(timer)
        child.stdin.end()
        child.kill('SIGTERM')
        waiting?.reject(new Error('Shell disconnected'))
        waiting = undefined
        ended()
    }
    const timer = setTimeout(close, 120000)
    timer.unref()
    child.on('close', close)
    child.on('error', close)
    child.stdin.on('error', close)
    child.stderr.resume()
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (text: string) => {
        output += text
        if (waiting) {
            const index = output.indexOf(waiting.marker)
            const end = index < 0 ? -1 : output.indexOf('\n', index)
            if (end >= 0) {
                const value = output.slice(index + waiting.marker.length, end)
                if (!/^\d{1,3}$/.test(value)) return close()
                const bytes = Buffer.from(output.slice(0, index))
                waiting.resolve({ exitCode: Number(value), output: bytes.subarray(-8192).toString(),
                    truncated: truncated || bytes.length > 8192, timedOut: Number(value) === 124 })
                waiting = undefined
                output = output.slice(end + 1)
                truncated = false
                timer.refresh()
            }
        }
        if (output.length > 8400) {
            output = output.slice(-8400)
            truncated = true
        }
    })
    child.stdin.write('exec 2>&1\n')
    const run = (command: string) => new Promise<Receipt>((resolve, reject) => {
        if (closed || waiting) return reject(new Error('Shell unavailable'))
        timer.refresh()
        const marker = randomUUID() + ':'
        waiting = { marker, resolve, reject }
        const quoted = command.replaceAll('\'', '\'\\\'\'')
        child.stdin.write(`eval '${quoted}' </dev/null; printf '${marker}%s\\n' "$?"\n`)
    })
    return { run, close }
}

export async function sessionCommand(id: unknown, start: boolean, actor: string, machine: HostConsoleName,
    vm: string | undefined, command: string) {
    const closed = { closed: true }
    if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/.test(id)) return closed
    const owner = JSON.stringify([actor, machine, vm])
    const session = active.get(id)
    if (!start) return session?.owner === owner ? session.run(command) : closed
    if (session || starting.has(id) || active.size + starting.size >= 32) return closed
    starting.add(id)
    try {
        const child = await openMachineStream(targetFor(machine), sessionLauncher(vm))
        const { run } = persistentShell(child, () => active.delete(id))
        active.set(id, { run, owner })
        return run(command)
    } finally { starting.delete(id) }
}
