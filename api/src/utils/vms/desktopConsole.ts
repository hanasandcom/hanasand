import { existsSync } from 'node:fs'
import { createConnection, type Socket } from 'node:net'

// SPICE opens independent display, input and cursor streams. Keep all of them
// inside the same authorized workspace session, never expose a TCP listener.
export function desktopConsole(name: string, send: (message: object) => void, binary = false) {
    if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,62}$/.test(name)) throw new Error('Invalid desktop name')
    const venus = '/var/lib/hanasand-pd/logs/' + name + '/qemu.spice'
    const path = existsSync(venus) ? venus : '/var/snap/lxd/common/lxd/logs/' + name + '/qemu.spice'
    const sockets = new Map<number, Socket>()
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
                if (existing) throw new Error('Duplicate desktop channel')
                const socket = createConnection(path)
                sockets.set(channel, socket)
                const relay = (value: string | null) => {
                    if (!closed) send({ type: 'display', channel, data: value })
                }
                socket.on('connect', () => relay('open'))
                socket.on('data', chunk => {
                    if (closed) return
                    if (!binary) return relay(chunk.toString('base64'))
                    const frame = Buffer.allocUnsafe(chunk.length + 1)
                    frame[0] = channel
                    chunk.copy(frame, 1)
                    send(frame)
                })
                socket.on('error', () => socket.destroy())
                socket.on('close', () => { sockets.delete(channel); relay(null) })
                return
            }
            if (!existing || typeof data !== 'string' || existing.writableLength > 262144) throw new Error('Invalid desktop input')
            existing.write(Buffer.from(data, 'base64'))
        },
        close() {
            closed = true
            for (const socket of sockets.values()) socket.destroy()
            sockets.clear()
        },
    }
}
