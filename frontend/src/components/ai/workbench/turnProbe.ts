// Silence alone isn't proof that work has stopped. Only a matching negative
// reply from this connection is evidence that the broker has lost a turn.
export function probeTurn(socket: WebSocket, conversationId: string, assistantMessageId: string) {
    return new Promise<'active' | 'missing' | 'unknown'>(resolve => {
        const nonce = crypto.randomUUID()
        const timer = setTimeout(() => finish('unknown'), 4000)
        function finish(status: 'active' | 'missing' | 'unknown') {
            clearTimeout(timer)
            socket.removeEventListener('message', receive)
            resolve(status)
        }
        function receive(event: MessageEvent) {
            try {
                const reply = JSON.parse(event.data)
                if (reply.type !== 'turn_probe_result' || reply.nonce !== nonce || typeof reply.active !== 'boolean') return
                finish(reply.active ? 'active' : 'missing')
            } catch { /* Ignore unrelated frames. */ }
        }
        socket.addEventListener('message', receive)
        try { socket.send(JSON.stringify({type: 'turn_probe', conversationId, assistantMessageId, nonce})) }
        catch { finish('unknown') }
    })
}
