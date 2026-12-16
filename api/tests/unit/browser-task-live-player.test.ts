import { EventEmitter } from 'node:events'
import { expect, test } from 'bun:test'
import WebSocket from 'ws'
import { normalizeBrowserTaskActions } from '../../src/handlers/tools/browserTaskActions.ts'
import { runIsolatedBrowserTask } from '../../src/handlers/tools/browserTaskRunner.ts'

test('browser actions allow only five bounded read-only scroll steps', () => {
    expect(normalizeBrowserTaskActions([{ type: 'scroll', deltaY: 2400 }])).toEqual({
        actions: [{ type: 'scroll', deltaY: 1200 }],
    })
    expect(normalizeBrowserTaskActions([{ type: 'click', x: 10, y: 10 }])).toEqual({
        error: 'Only read-only scroll actions are supported.',
    })
    expect(normalizeBrowserTaskActions(Array.from({ length: 6 }, () => ({ type: 'scroll', deltaY: 100 }))))
        .toEqual({ error: 'Actions must be an array of up to five read-only scroll steps.' })
})

test('browser runner scrolls the isolated page and streams its captured frame', async () => {
    const emitted: Array<{ name: string; data: Record<string, unknown> }> = []
    const sent: Array<Record<string, unknown>> = []

    class ActionBrowserSocket extends EventEmitter {
        readyState = WebSocket.CONNECTING

        constructor() {
            super()
            setTimeout(() => {
                this.readyState = WebSocket.OPEN
                this.emit('open')
            }, 0)
        }

        send(raw: string) {
            const message = JSON.parse(raw) as Record<string, unknown>
            sent.push(message)
            if (message.type === 'start') {
                setTimeout(() => this.emitMessage({ type: 'ready', target: message.target }), 0)
            }
            if (message.type === 'wheel') {
                setTimeout(() => this.emitMessage({
                    type: 'live_frame', image: 'ZmFrZQ==', width: 640, height: 400,
                    url: 'https://example.com/', title: 'Example', capturedAt: new Date().toISOString(),
                    reason: 'interaction', evidence: { textExcerpt: 'Page after scrolling.' },
                }), 20)
            }
            if (message.type === 'end') this.readyState = WebSocket.CLOSED
        }

        close() { this.readyState = WebSocket.CLOSED }

        private emitMessage(value: Record<string, unknown>) {
            this.emit('message', Buffer.from(JSON.stringify(value)))
        }
    }

    const result = await runIsolatedBrowserTask({
        url: new URL('https://example.com/'), actorId: 'browser-task-test', timeoutMs: 5000,
        clientId: 'browser-client-id', chatId: 'b27905c6-9ace-47ca-a13d-4a0c738d18a7',
        actions: [{ type: 'scroll', deltaY: 640 }],
        emit: (name, data) => emitted.push({ name, data }),
        socketFactory: () => new ActionBrowserSocket() as unknown as WebSocket,
    })

    expect(sent).toContainEqual({ type: 'wheel', x: 640, y: 400, deltaX: 0, deltaY: 640 })
    expect(emitted.some(event => event.data.label === 'Scrolling example.com (1/1)')).toBe(true)
    expect(emitted.some(event => event.data.label === 'Page preview after scrolling example.com')).toBe(true)
    expect(result.screenshot?.image).toBe('ZmFrZQ==')
})
