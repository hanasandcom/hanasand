import { randomUUID } from 'node:crypto'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { openMachineStream, targetFor, type HostConsoleName } from '#utils/hostSshTransport.ts'
import { sessionLauncher } from './machineScript.ts'

type Receipt = { output: string, exitCode: number, truncated: boolean, timedOut: boolean }
type Job = { id: string, command: string, result: Promise<Receipt | { closed: true }>, delivered: boolean }
type Session = { owner: string, shell: ReturnType<typeof persistentShell>, seen: Set<string>, job?: Job }
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i
const closed = { closed: true } as const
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
        clearInterval(keepIdle)
        child.stdin.end()
        child.kill('SIGTERM')
        waiting?.reject(new Error('Shell disconnected'))
        waiting = undefined
        ended()
    }
    let timer: ReturnType<typeof setTimeout>
    function renew(ms: number) {
        clearTimeout(timer)
        timer = setTimeout(close, ms)
        timer.unref()
    }
    // NUL is reserved for the remote supervisor. Only authenticated polls renew a busy command.
    const keepIdle = setInterval(() => {
        if (!waiting && !closed) child.stdin.write('\0')
    }, 30000)
    keepIdle.unref()
    renew(120000)
    const touch = () => {
        if (waiting && !closed) {
            timer.refresh()
            child.stdin.write('\0')
        }
    }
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
                renew(12 * 60000)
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
        renew(120000)
        const marker = randomUUID() + ':'
        waiting = { marker, resolve, reject }
        const quoted = command.replaceAll('\'', '\'\\\'\'')
        child.stdin.write(`eval '${quoted}' </dev/null; printf '${marker}%s\\n' "$?"\n`)
    })
    // Do not stream partial lines, framing bytes or a partial secret after buffer rollover.
    const snapshot = () => waiting && !truncated ? output.slice(0, output.lastIndexOf('\n') + 1) : ''
    return { run, close, touch, snapshot }
}

export async function sessionCommand(id: unknown, start: boolean, actor: string, machine: HostConsoleName,
    vm: string | undefined, command: string, commandId?: unknown, poll = false) {
    const legacy = commandId === undefined
    if (legacy) commandId = randomUUID()
    if (typeof id !== 'string' || !uuid.test(id) || typeof commandId !== 'string' || !uuid.test(commandId)) return closed
    const owner = JSON.stringify([actor, machine, vm])
    let session = active.get(id)
    if (start) {
        if (poll || session || starting.has(id) || active.size + starting.size >= 32) return closed
        starting.add(id)
        try {
            const child = await openMachineStream(targetFor(machine), sessionLauncher(vm))
            const shell = persistentShell(child, () => active.delete(id))
            session = { shell, owner, seen: new Set() }
            active.set(id, session)
        } finally { starting.delete(id) }
    }
    if (!session || session.owner !== owner) return closed
    if (poll) {
        if (session.job?.id !== commandId || session.job.command !== command) return closed
        session.shell.touch()
    } else {
        if (session.seen.has(commandId) || (session.job && !session.job.delivered)) return closed
        session.seen.add(commandId)
        const result = session.shell.run(command).catch(() => closed)
        session.job = { id: commandId, command, result, delivered: false }
    }
    const job = session.job
    let timer: ReturnType<typeof setTimeout> | undefined
    try {
        const pending = new Promise<{ pending: true, output: string }>(resolve => {
            timer = setTimeout(() => resolve({ pending: true, output: session.shell.snapshot() }), legacy ? 115000 : 1000)
        })
        const result = await Promise.race([job.result, pending])
        if ('pending' in result && legacy) {
            session.shell.close()
            return closed
        }
        if (!('pending' in result)) job.delivered = true
        return result
    } finally { clearTimeout(timer) }
}
