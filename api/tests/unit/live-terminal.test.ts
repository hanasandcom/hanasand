import { test, expect } from 'bun:test'
import { EventEmitter } from 'node:events'
import WebSocket from 'ws'
import { watch, publish } from '../../src/plugins/ws/liveTerminal.ts'

function fake() {
    const messages: string[] = []
    const socket = Object.assign(new EventEmitter(), {
        readyState: WebSocket.OPEN, bufferedAmount: 0,
        send(data: string) { messages.push(data) },
    }) as unknown as WebSocket
    return { socket, messages }
}

test('only a current watch code receives output, never input or old logs', () => {
    const host = fake()
    const viewer = fake()
    publish(host.socket)
    const id = JSON.parse(host.messages[0]).id
    expect(watch(viewer.socket, 'watch invalid')).toBe(true)
    expect(watch(viewer.socket, 'watch ' + id)).toBe(true)
    host.socket.emit('message', 'ok\x1b[2J\n')
    expect(JSON.parse(viewer.messages.at(-1)!).content).toBe('ok[2J\r\n')
    expect(host.messages.length).toBe(1)
    watch(viewer.socket, 'unwatch')
    expect(viewer.messages.at(-1)).toContain('Detached')
    host.socket.emit('close')
    watch(viewer.socket, 'watch ' + id)
    expect(viewer.messages.at(-1)).toContain('unavailable')
})
