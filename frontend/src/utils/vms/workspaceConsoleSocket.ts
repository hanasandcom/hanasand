import { authenticateConsoleSocket, vmConsoleSocketUrl } from '@/utils/vms/authenticateConsoleSocket'

export class ConsoleAccessDenied extends Error {}

export async function openWorkspaceConsoleSocket(apiWss: string, host: 'inspur' | 'ovh' | undefined, name: string | undefined, id: string, token: string, signal: AbortSignal, onOpen: () => void, shellSlot?: number) {
    let ticket = ''
    if (!host) {
        const response = await fetch(`/api/vm-console-ticket/${encodeURIComponent(name || '')}`, { cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]) })
        const payload = await response.json().catch(() => ({}))
        if ([401, 403, 404].includes(response.status)) throw new ConsoleAccessDenied('Console access is no longer available in this workspace.')
        if (!response.ok || typeof payload.ticket !== 'string') throw new Error('VM console authorization is unavailable.')
        ticket = payload.ticket
    }
    const url = vmConsoleSocketUrl(apiWss, host, name)
    const socket = new WebSocket(url)
    socket.onopen = () => {
        void authenticateConsoleSocket(socket, url, id, token, ticket, shellSlot).catch(() => socket.close())
        onOpen()
    }
    return socket
}

export function refreshWorkspaceConsoleTicket(socket: WebSocket, name: string, onDenied: () => void) {
    let pending = false
    return async () => {
        if (pending || socket.readyState !== WebSocket.OPEN) return
        pending = true
        try {
            const response = await fetch(`/api/vm-console-ticket/${encodeURIComponent(name)}`, { cache: 'no-store', signal: AbortSignal.timeout(10000) })
            if ([401, 403, 404].includes(response.status)) return onDenied()
            if (!response.ok) return
            const payload = await response.json()
            if (typeof payload.ticket === 'string' && socket.readyState === WebSocket.OPEN) {
                socket.send(JSON.stringify({ type: 'workspace-auth', ticket: payload.ticket }))
            }
        } catch {
            // The next server renewal request retries while the current ticket remains valid.
        } finally { pending = false }
    }
}
