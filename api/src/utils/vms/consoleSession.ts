import { stripVTControlCharacters } from 'node:util'
import { desktopConsole } from './desktopConsole.ts'
import { getLocalLxdInstance } from './lxd.ts'
import { openLxdBootConsole, openLxdConsole } from './lxdConsole.ts'
import { poolAssignmentPending } from './nginxInstances.ts'

const defaults = {
    state: async (name: string): Promise<string | null | Awaited<ReturnType<typeof getLocalLxdInstance>>> => {
        // A pending reserve has no public instance yet. Recheck the shared inventory
        // cache without issuing state requests for the nonexistent logical name.
        if (await poolAssignmentPending(name)) return null
        return getLocalLxdInstance(name)
    },
    shell: openLxdConsole,
    boot: openLxdBootConsole,
}

// Keep the browser session alive across guest shutdown and agent startup. All channels
// belong to the already-authorized browser session and are closed on revocation.
export function startConsoleSession(name: string, send: (message: object) => boolean, dependencies = defaults, retryMs = 2000, terminalKey?: string, binaryDisplay = false,
    displayTransport?: { waitForDrain: () => Promise<boolean>, isOpen: () => boolean, pauseInput?: () => void, resumeInput?: () => void }) {
    let desktop: ReturnType<typeof desktopConsole> | undefined
    let closed = false
    let shell: Awaited<ReturnType<typeof openLxdConsole>> | undefined
    let boot: Awaited<ReturnType<typeof openLxdBootConsole>> | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let connecting = false
    let openingBoot = false
    let bootTail = ''
    let partialEscape = ''
    let connected = false
    let fastRetries = 12
    let restarting = false
    let status = ''
    let cols = 100, rows = 30
    const report = (message: string) => {
        if (closed || message === status) return
        status = message
        send({ type: 'status', message })
    }
    const retry = (delay = retryMs) => { if (!closed && !timer) timer = setTimeout(() => { timer = undefined; void connect() }, delay) }
    const output = (data: string) => { if (!closed) send({ type: 'output', data }) }
    const bootOutput = (data: string) => {
        if (closed) return
        // The serial websocket can split a terminal color sequence between frames.
        const chunk = partialEscape + data
        const lastEscape = chunk.lastIndexOf(String.fromCharCode(27))
        const suffix = lastEscape < 0 ? '' : chunk.slice(lastEscape + 1)
        const pending = lastEscape >= 0 && (!suffix || /^\[[0-?]*[ -/]*$/.test(suffix))
        partialEscape = pending && suffix.length < 128 ? chunk.slice(lastEscape) : ''
        const text = stripVTControlCharacters(pending ? chunk.slice(0, lastEscape) : chunk).replace(/\r/g, '')
        if (!text) return
        send({ type: 'boot-output', data: text })
        bootTail = (bootTail + text).slice(-2000)
        if (!restarting && /reboot: Restarting system|Reached target .*Reboot|Restarting system\./i.test(bootTail)) {
            restarting = true
            report('VM is restarting…')
        }
    }
    async function attachBoot() {
        openingBoot = true
        try {
            let ended = false
            const channel = await dependencies.boot(name, bootOutput, () => {
                ended = true
                boot = undefined
                retry()
            })
            if (closed || ended) channel.close()
            else boot = channel
        } catch {
            if (!closed) send({ type: 'boot-error', message: 'Boot log unavailable. Retrying automatically…' })
            retry()
        } finally { openingBoot = false }
    }
    async function connect() {
        if (closed) return
        if (connecting) { retry(); return }
        connecting = true
        try {
            let instance: Awaited<ReturnType<typeof getLocalLxdInstance>> | undefined
            let state: string | null
            try {
                const observed = await dependencies.state(name)
                if (observed && typeof observed === 'object') {
                    instance = observed
                    state = observed.status ?? null
                } else state = observed
            } catch {
                if (closed) return
                report('Waiting for the VM host to prepare this VM…')
                retry()
                return
            }
            if (closed) return
            if (state === null) {
                report('Waiting for the VM host to prepare this VM…')
                if (!connected && fastRetries > 0) {
                    fastRetries--
                    retry(Math.min(250, retryMs))
                } else retry()
                return
            }
            if (state !== 'Running') {
                report(restarting ? `VM is restarting… (${state.toLowerCase()})` : `VM is ${state.toLowerCase()}. Waiting for it to start…`)
                retry()
                return
            }
            if (instance && !boot && !shell) {
                if (instance.config?.['user.hanasand.desktop'] === 'argon') {
                    desktop = desktopConsole(name, send, binaryDisplay, displayTransport)
                    return
                }
            }
            // The read-only serial log can lag behind an already usable guest agent.
            if (!boot && !openingBoot) void attachBoot()
            if (closed) return
            if (!shell) {
                report(restarting ? 'VM is restarting… Waiting for the login console.' : connected ? 'Reconnecting to the VM…' : 'Opening console…')
                let ended = false
                const channel = await dependencies.shell(name, output, () => {
                    ended = true
                    shell = undefined
                    report(restarting ? 'VM is restarting…' : 'Console disconnected. Checking VM…')
                    retry()
                }, terminalKey, instance)
                if (closed || ended) { channel.close(); retry(); return }
                shell = channel
                connected = true
                restarting = false
                bootTail = ''
                status = ''
                shell.resize(cols, rows)
                send({ type: 'ready', username: shell.username })
            }
            // Retry a missing serial channel without disturbing the connected shell.
            if (!boot && !openingBoot) retry()
        } catch {
            report(restarting ? 'VM is restarting… Waiting for the login console.' : 'VM console unavailable. Retrying automatically…')
            retry()
        } finally { connecting = false }
    }
    void connect()
    return {
        write: (data: string) => desktop ? desktop.write(data) : shell?.write(data),
        resize: (width: number, height: number) => { cols = width; rows = height; shell?.resize(cols, rows) },
        close: () => { closed = true; clearTimeout(timer); desktop?.close(); shell?.close(); boot?.close() },
    }
}
