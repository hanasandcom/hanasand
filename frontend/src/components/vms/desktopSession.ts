import { SpiceMainConn } from 'spice-client'

export function desktopSession(panel: HTMLElement, socket: WebSocket, connected: () => void) {
    const channels: EventTarget[] = []
    const channelStates: Array<{ readyState: number }> = []
    let disposed = false
    const uri = {
        openChannel() {
            const channel = channels.length
            function write(data: string | null) {
                if (disposed || socket.readyState !== WebSocket.OPEN || channelStates[channel]?.readyState >= 2) return
                socket.send(JSON.stringify({ type: 'input', data: JSON.stringify({ channel, data }) }))
            }
            const stream = Object.assign(new EventTarget(), {
                url: uri, binaryType: 'arraybuffer', readyState: 0,
                send(buffer: ArrayBuffer) {
                    const bytes = new Uint8Array(buffer)
                    for (let i = 0; i < bytes.length; i += 8192) {
                        write(btoa(String.fromCharCode(...bytes.subarray(i, i + 8192))))
                    }
                },
                close() {
                    if (this.readyState >= 2) return
                    this.readyState = 2
                    write(null)
                },
            })
            channels.push(stream)
            channelStates.push(stream)
            write('open')
            return stream
        },
    }
    // spice-client sends CSS offsets directly. Convert only its canvas events
    // to framebuffer pixels, including any object-fit padding in fullscreen.
    function mapPointer(event: MouseEvent) {
        const canvas = event.target
        if (!(canvas instanceof HTMLCanvasElement)) return
        const rect = canvas.getBoundingClientRect()
        const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height)
        if (!scale || !Number.isFinite(scale)) return
        const pixel = (pos: number, size: number, pixels: number) =>
            Math.max(0, Math.min(pixels - 1, Math.floor((pos - (size - pixels * scale) / 2) / scale)))
        Object.defineProperties(event, {
            offsetX: { value: pixel(event.clientX - rect.left, rect.width, canvas.width) },
            offsetY: { value: pixel(event.clientY - rect.top, rect.height, canvas.height) },
        })
    }
    for (const type of ['mousemove', 'mousedown', 'mouseup'] as const) panel.addEventListener(type, mapPointer, true)
    panel.replaceChildren()
    const session = new SpiceMainConn({ uri, screen_id: panel.id, password: '', scale_view: true,
        onsuccess: connected, onerror: () => { if (!disposed) socket.close() } })
    return {
        receive(channel: number, value: string | ArrayBuffer | null) {
            if (disposed) return
            const stream = channels[channel]
            if (!stream) return
            if (value === null) {
                if (channel === 0) { socket.close(); return }
                const channelState = channelStates[channel]
                if (channelState && channelState.readyState !== 3) {
                    channelState.readyState = 3
                    stream.dispatchEvent(new Event('close'))
                }
                return
            }
            if (value === 'open') {
                Object.assign(stream, { readyState: 1 })
                stream.dispatchEvent(new Event('open'))
            } else {
                const data = typeof value !== 'string' ? value : Uint8Array.from(atob(value), char => char.charCodeAt(0)).buffer
                stream.dispatchEvent(new MessageEvent('message', { data }))
            }
        },
        close() {
            disposed = true
            for (const type of ['mousemove', 'mousedown', 'mouseup'] as const) panel.removeEventListener(type, mapPointer, true)
            session.stop()
            panel.replaceChildren()
        },
    }
}
