import { randomUUID } from 'node:crypto'
import WebSocket from 'ws'
import type { FastifyInstance } from 'fastify'
import { validateSession } from '#utils/auth/session.ts'
import { deviceProofFromWebSocket } from '#utils/auth/deviceProofRequest.ts'

const rooms = new Map<string, Set<WebSocket>>()
const watching = new Map<WebSocket, string>()
function update(socket: WebSocket, content: string) {
    if (socket.readyState !== WebSocket.OPEN) return
    if (socket.bufferedAmount > 131072) { socket.close(1013); return }
    socket.send(JSON.stringify({ type: 'update', content, participants: 1 }))
}
function leave(socket: WebSocket) {
    const id = watching.get(socket)
    if (id) rooms.get(id)?.delete(socket)
    watching.delete(socket)
}
export function watch(socket: WebSocket, line: string) {
    if (line === 'unwatch') {
        leave(socket)
        update(socket, 'Detached\r\n')
        return true
    }
    if (!line.startsWith('watch ')) return false
    const id = line.slice(6).trim()
    const viewers = rooms.get(id)
    if (!viewers || viewers.size >= 8) {
        update(socket, 'Stream unavailable\r\n')
        return true
    }
    if (!watching.has(socket)) socket.once('close', () => leave(socket))
    leave(socket)
    watching.set(socket, id)
    viewers.add(socket)
    update(socket, 'Live · read only · unwatch to leave\r\n')
    return true
}
export function publish(socket: WebSocket) {
    const id = randomUUID()
    const viewers = new Set<WebSocket>()
    rooms.set(id, viewers)
    const timer = setTimeout(() => socket.close(1000), 30 * 60 * 1000)
    socket.once('close', () => {
        clearTimeout(timer)
        rooms.delete(id)
        for (const viewer of viewers) {
            watching.delete(viewer)
            update(viewer, '\r\nStream ended\r\n')
        }
        viewers.clear()
    })
    socket.send(JSON.stringify({ id }))
    let last = 0
    socket.on('message', raw => {
        const text = raw.toString()
        if (Buffer.byteLength(text) > 32768 || Date.now() - last < 100) return
        last = Date.now()
        const safe = Array.from(text).filter(c => c === '\n' || c === '\t' || (c >= ' ' && (c < '\x7f' || c > '\x9f'))).join('').replaceAll('\n', '\r\n')
        for (const viewer of viewers) update(viewer, safe)
    })
}
export function registerLiveTerminal(app: FastifyInstance) {
    app.get('/api/ws/terminal-live', { websocket: true }, (socket, request) => {
        if (request.headers.origin) return socket.close(1008)
        const deadline = setTimeout(() => socket.close(1008), 10000)
        socket.once('close', () => clearTimeout(deadline))
        socket.once('message', raw => {
            void (async () => {
                try {
                    if (Buffer.byteLength(raw.toString()) > 4096) throw new Error()
                    const auth = JSON.parse(raw.toString())
                    if (auth.type !== 'auth' || typeof auth.id !== 'string' || typeof auth.token !== 'string') throw new Error()
                    const session = await validateSession({ id: auth.id, token: auth.token, deviceProof: deviceProofFromWebSocket(request, auth.dpop) })
                    if (!session?.user.active || socket.readyState !== WebSocket.OPEN) throw new Error()
                    clearTimeout(deadline)
                    publish(socket)
                } catch { socket.close(1008) }
            })()
        })
    })
}
