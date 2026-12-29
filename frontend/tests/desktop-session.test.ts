import { expect, mock, test } from 'bun:test'

const openedStreams: Array<EventTarget & { readyState: number }> = []
mock.module('spice-client', () => ({
    SpiceMainConn: class {
        constructor(options: { uri: { openChannel: () => EventTarget & { readyState: number } } }) {
            openedStreams.push(options.uri.openChannel())
            openedStreams.push(options.uri.openChannel())
        }
        stop() {}
    },
}))

const { desktopSession } = await import('../src/components/vms/desktopSession')

class TestPanel extends EventTarget {
    id = 'desktop-test'
    replaceChildren() {}
}

test('closing a SPICE subchannel does not close the parent VM console', () => {
    openedStreams.length = 0
    const sent: string[] = []
    const socket = {
        readyState: WebSocket.OPEN,
        send: (message: string) => sent.push(message),
        close() { this.readyState = WebSocket.CLOSED },
    }
    const session = desktopSession(new TestPanel() as unknown as HTMLElement, socket as unknown as WebSocket, () => {})
    let subchannelClosed = false
    openedStreams[1]?.addEventListener('close', () => { subchannelClosed = true })

    session.receive(1, 'open')
    session.receive(1, null)

    expect(subchannelClosed).toBe(true)
    expect(openedStreams[1]?.readyState).toBe(3)
    expect(socket.readyState).toBe(WebSocket.OPEN)
    expect(sent).toHaveLength(2)
    session.close()
})

test('closing the SPICE main channel still closes the VM console for automatic reconnect', () => {
    openedStreams.length = 0
    const socket = {
        readyState: WebSocket.OPEN,
        send() {},
        close() { this.readyState = WebSocket.CLOSED },
    }
    const session = desktopSession(new TestPanel() as unknown as HTMLElement, socket as unknown as WebSocket, () => {})
    session.receive(0, null)

    expect(socket.readyState).toBe(WebSocket.CLOSED)
    session.close()
})
