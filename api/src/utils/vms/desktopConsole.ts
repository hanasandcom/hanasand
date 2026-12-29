import { existsSync } from 'node:fs'
import { createConnection, type Socket } from 'node:net'
import { createDesktopBackpressureRelay, createDesktopInputQueue } from './desktopBackpressure.ts'

// SPICE opens independent display, input and cursor streams. Keep all of them
// inside the same authorized workspace session, never expose a TCP listener.
export function desktopConsole(name: string, send: (message: object) => boolean, binary = false,
    transport?: { waitForDrain: () => Promise<boolean>, isOpen: () => boolean, pauseInput?: () => void, resumeInput?: () => void }) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(name)) throw new Error('Invalid desktop name')
    const venus = '/var/lib/hanasand-pd/logs/' + name + '/qemu.spice'
    const path = existsSync(venus) ? venus : '/var/snap/lxd/common/lxd/logs/' + name + '/qemu.spice'
    const sockets = new Map<number, Socket>()
    const relays = new Map<number, ReturnType<typeof createDesktopBackpressureRelay<Buffer | { type: 'display', channel: number, data: string | null }>>>()
    const inputs = new Map<number, ReturnType<typeof createDesktopInputQueue>>()
    let closed = false
    send({ type: 'desktop' })
    return {
        write(input: string) {
            if (closed) return
            const { channel, data } = JSON.parse(input)
            if (!Number.isInteger(channel) || channel < 0 || channel >= 12) throw new Error('Invalid desktop channel')
            const existing = sockets.get(channel)
            if (data === null) {
                existing?.destroy()
                return
            }
            if (data === 'open') {
                if (existing) return
                const socket = createConnection(path)
                sockets.set(channel, socket)
                const frames = createDesktopBackpressureRelay<Buffer | { type: 'display', channel: number, data: string | null }>({
                    send,
                    sizeOf: frame => Buffer.isBuffer(frame) ? frame.length : Buffer.byteLength(JSON.stringify(frame)),
                    waitForDrain: () => transport?.waitForDrain() ?? Promise.resolve(false),
                    isOpen: () => !closed && (transport?.isOpen() ?? true),
                    pause: () => socket.pause(),
                    resume: () => socket.resume(),
                })
                relays.set(channel, frames)
                const inputQueue = createDesktopInputQueue({
                    write: data => socket.write(data),
                    pause: () => transport?.pauseInput?.(),
                    resume: () => transport?.resumeInput?.(),
                })
                inputs.set(channel, inputQueue)
                socket.on('drain', () => inputQueue.drain())
                const relay = (value: string | null) => {
                    if (!closed) void frames.push({ type: 'display', channel, data: value })
                }
                socket.on('connect', () => relay('open'))
                socket.on('data', chunk => {
                    if (closed) return
                    if (binary) {
                        const frame = Buffer.allocUnsafe(chunk.length + 1)
                        frame[0] = channel
                        chunk.copy(frame, 1)
                        void frames.push(frame)
                    } else void frames.push({ type: 'display', channel, data: chunk.toString('base64') })
                })
                socket.on('error', () => socket.destroy())
                socket.on('close', () => {
                    sockets.delete(channel)
                    relays.delete(channel)
                    inputs.get(channel)?.close()
                    inputs.delete(channel)
                    if (closed) frames.close()
                    else void frames.end({ type: 'display', channel, data: null })
                })
                return
            }
            if (typeof data !== 'string') throw new Error('Invalid desktop input')
            // Late messages can arrive after a channel closes. They belong to
            // the old SPICE stream and must not tear down the parent console.
            if (!existing || existing.destroyed) return
            const inputQueue = inputs.get(channel)
            if (!inputQueue) return
            inputQueue.push(Buffer.from(data, 'base64'))
        },
        close() {
            closed = true
            for (const frames of relays.values()) frames.close()
            relays.clear()
            for (const input of inputs.values()) input.close()
            inputs.clear()
            for (const socket of sockets.values()) socket.destroy()
            sockets.clear()
        },
    }
}
