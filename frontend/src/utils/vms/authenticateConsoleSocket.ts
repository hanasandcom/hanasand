import { createDeviceProof } from '@/utils/auth/deviceProof'

export async function authenticateConsoleSocket(socket: WebSocket | undefined, url: string, id: string, token: string, workspaceTicket?: string, shellSlot?: number) {
    if (!socket) return
    const { proof } = await createDeviceProof(token, 'GET', url)
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'auth', binaryDisplay: true, id, token, dpop: proof, workspaceTicket, shellSlot }))
}

export function vmConsoleSocketUrl(base: string, host?: 'inspur' | 'ovh', name?: string) {
    return base + (host ? '/host/' + encodeURIComponent(host) + '/console' : '/vm/' + encodeURIComponent(name || '') + '/console')
}
