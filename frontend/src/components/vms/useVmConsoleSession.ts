import { claimShellSlot } from '@/utils/vms/shellSlot'
import { useEffect, useRef, useState } from 'react'
import { bindVmTerminal, openVmTerminal } from './openVmTerminal'
import config from '@/config'
import { getCookie } from 'hanasand/cookies'
import { prepareVmConsoleSession } from '@/utils/vms/consolePreflight'
import { watchConsoleIdle } from '@/utils/vms/consoleIdle'
import { ConsoleAccessDenied, openWorkspaceConsoleSocket, refreshWorkspaceConsoleTicket } from '@/utils/vms/workspaceConsoleSocket'
import { useVmConsoleBootLog } from './useVmConsoleBootLog'
import { useVmProvisioningStatus } from './useVmProvisioningStatus'
import { ConsoleStartupProbe } from './consoleStartupTiming'
import type { StartupMeasurementOptions } from './consoleStartupTiming'
export function useVmConsoleSession(name?: string, host?: 'inspur' | 'ovh', enabled = true, organizationId?: string,
    startup?: StartupMeasurementOptions) {
    const container = useRef<HTMLDivElement>(null)
    const screen = useRef<HTMLDivElement>(null)
    const [desktop, setDesktop] = useState(false)
    const boot = useVmConsoleBootLog()
    const reconnect = useRef<() => void>(() => {})
    const [status, setStatus] = useState('Connecting…')
    const [username, setUsername] = useState('')
    const [opening, setOpening] = useState(true)
    const provisioning = useVmProvisioningStatus(name, enabled, organizationId)
    const startupRef = useRef(startup)
    startupRef.current = startup
    useEffect(() => {
        let display: ReturnType<typeof import('./desktopSession').desktopSession> | undefined
        setDesktop(false)
        let disposed = false
        const controller = new AbortController()
        let socket: WebSocket | undefined, retry: ReturnType<typeof setTimeout> | undefined
        let connectionAttempt = 0
        let connectionCount = 0
        let readyCount = 0
        const startupProbe = new ConsoleStartupProbe()
        let disposeTerminal: (() => void) | undefined
        setStatus(host ? 'Connecting…' : 'Checking container…')
        setOpening(true)
        setUsername('')
        boot.reset()
        if (!enabled) {
            setOpening(false)
            setStatus('Checking workspace…')
            return () => { disposed = true; controller.abort() }
        }
        void (async () => {
            // A newly accepted project is already starting. The workspace ticket still checks VM access.
            const prepared = startupRef.current?.provisioning || await prepareVmConsoleSession(name, host, controller.signal, message => { if (!disposed) setStatus(message) }, error => {
                if (!disposed) { setOpening(false); setStatus(error instanceof Error ? error.message : 'Unable to open container.'); reconnect.current = () => window.location.reload() }
            })
            if (!prepared || disposed) return
            const slot = name && !host ? await claimShellSlot(name, controller.signal) : undefined
            if (disposed) return
            const opened = await openVmTerminal(() => disposed ? null : container.current)
            if (!opened || !container.current || disposed) { opened?.terminal.dispose(); return }
            let ready = false
            let failed = false
            const { terminal, sendSize, write, dispose } = bindVmTerminal(
                opened, container.current, () => ready ? socket : undefined, () => !disposed, setStatus,
            )
            disposeTerminal = dispose
            const idle = watchConsoleIdle(controller.signal, () => {
                connectionAttempt++
                clearTimeout(retry)
                ready = false
                socket?.close(4000, 'Idle timeout')
                display?.close()
                display = undefined
                setOpening(false)
                setStatus('Disconnected due to inactivity. Reconnect to continue.')
            })
            let delay = 1000
            const schedule = () => {
                clearTimeout(retry)
                setStatus('Connection lost. Reconnecting automatically…')
                retry = setTimeout(() => { void connect() }, delay)
                delay = Math.min(15000, delay * 2)
            }
            const connect = async () => {
                if (disposed || !idle.check()) return
                const connectStartedAt = Date.now()
                const connectNumber = ++connectionCount
                let refresh: (() => Promise<void>) | undefined
                let retryable = false
                display?.close()
                display = undefined
                const attempt = ++connectionAttempt
                clearTimeout(retry)
                if (socket) { socket.onclose = null; socket.close() }
                ready = false
                failed = false
                try {
                    const nextSocket = await openWorkspaceConsoleSocket(config.url.api_wss, host, name, getCookie('id') || '', decodeURIComponent(getCookie('access_token') || ''), controller.signal, () => { if (!disposed && attempt === connectionAttempt) setStatus('Opening console…') }, slot)
                    if (disposed || attempt !== connectionAttempt) { nextSocket.close(); return }
                    socket = nextSocket
                    // Boot and service installation can outlast the initial workspace ticket.
                    if (!host) {
                        refresh = refreshWorkspaceConsoleTicket(nextSocket, name || '', () => {
                            if (disposed || attempt !== connectionAttempt || nextSocket.readyState !== WebSocket.OPEN) return
                            failed = true
                            setOpening(false)
                            setStatus('Console access is no longer available in this workspace.')
                            nextSocket.close(4003)
                        })
                    }
                } catch (error) {
                    if (disposed || attempt !== connectionAttempt) return
                    if (!(error instanceof ConsoleAccessDenied)) return schedule()
                    failed = true
                    setOpening(false)
                    setStatus(error.message)
                    return
                }
                socket.binaryType = 'arraybuffer'
                const active = socket
                socket.onmessage = async event => {
                    if (disposed || attempt !== connectionAttempt) return
                    try {
                        if (event.data instanceof ArrayBuffer) {
                            const channel = new Uint8Array(event.data)[0]
                            display?.receive(channel, event.data.slice(1))
                            return
                        }
                        const message = JSON.parse(event.data)
                        if (message.type === 'renew-workspace') {
                            if (idle.check()) void refresh?.()
                        } else if (message.type === 'desktop') {
                            setDesktop(true)
                            setStatus('Opening desktop…')
                            const { desktopSession } = await import('./desktopSession')
                            if (disposed || attempt !== connectionAttempt || !screen.current || active.readyState !== WebSocket.OPEN) return
                            display = desktopSession(screen.current, active, () => {
                                delay = 1000
                                setStatus('Connected to PureDarwin')
                                setOpening(false)
                            })
                        } else if (message.type === 'display') {
                            display?.receive(message.channel, message.data)
                        } else if (message.type === 'output') {
                            startupProbe.output(message.data, startupRef.current)
                            write(message.data)
                        } else if (message.type === 'ready') {
                            const readyAt = Date.now()
                            readyCount++
                            ready = true
                            setUsername(message.username)
                            delay = 1000
                            setStatus('Connected')
                            setOpening(false)
                            sendSize()
                            terminal.focus()
                            startupProbe.ready(startupRef.current, readyAt, connectStartedAt, connectNumber, readyCount, socket)
                        } else if (message.type === 'error') {
                            retryable = message.retryable === true
                            failed = !retryable
                            setOpening(false)
                            setStatus(message.message)
                        } else if (message.type === 'status') {
                            ready = false
                            setStatus(message.message)
                        } else if (message.type === 'boot-output') {
                            boot.setError('')
                            boot.setOutput(previous => (previous + message.data).slice(-65536))
                        } else if (message.type === 'boot-error') {
                            boot.setError(message.message)
                        } else if (message.type === 'closed') setStatus('Console disconnected. Reconnecting…')
                    } catch {
                        setStatus('Invalid console response. Reconnect to try again.')
                    }
                }
                socket.onerror = () => {
                    if (!disposed && attempt === connectionAttempt && !failed) setStatus('Connection lost. Reconnecting automatically…')
                }
                socket.onclose = event => {
                    if (disposed || attempt !== connectionAttempt) return
                    display?.close()
                    display = undefined
                    ready = false
                    if (failed || (event.code === 1008 && !retryable)) return
                    schedule()
                }
            }
            reconnect.current = () => { idle.reset(); delay = 1000; void connect() }
            void connect()
        })().catch(() => { if (!disposed) setStatus('Unable to load the console. Try again.') })
        return () => {
            disposed = true
            controller.abort()
            clearTimeout(retry)
            startupProbe.dispose()
            reconnect.current = () => {}
            socket?.close()
            display?.close()
            disposeTerminal?.()
        }
    }, [name, host, enabled])
    return { desktop, screen, container, boot, reconnect, status, setStatus, username, opening, provisioning }
}
