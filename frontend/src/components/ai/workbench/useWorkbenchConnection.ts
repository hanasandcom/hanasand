import { useEffect } from 'react'
import config from '@/config'
import { createWorkbenchSocket } from './workbenchSocket'
import type { WorkbenchState } from './useWorkbenchState'
import { getCookie } from '@/utils/cookies/cookies'
import { createDeviceProof } from '@/utils/auth/deviceProof'

export function useWorkbenchConnection(state: WorkbenchState) {
    const { socketRef, reconnectTimerRef, shouldReconnectRef, setIsConnected, setStatusNotice, handleSocketMessageRef } = state
    useEffect(() => {
        shouldReconnectRef.current = true
        const connect = () => {
            const guestSuffix = state.isAuthenticated ? '' : '?guest=1'
            const ws = createWorkbenchSocket(`${config.url.api_client_wss}/client/ws/gpt${guestSuffix}`)
            socketRef.current = ws
            ws.onopen = () => {
                const token = getCookie('access_token') || ''
                const id = getCookie('id') || ''
                const shouldAuthenticate = state.isAuthenticated
                setIsConnected(!shouldAuthenticate)
                setStatusNotice(null)
                if (!shouldAuthenticate) return
                if (!token || !id) {
                    setStatusNotice('Sign in again to connect securely to AI.')
                    return
                }
                const proofUrl = `${config.url.api_client_wss.replace(/^ws/, 'http')}/client/ws/gpt`
                    .replace(/^http:/, 'https:')
                void createDeviceProof(token, 'GET', proofUrl).then(proof => {
                    if (ws.readyState !== WebSocket.OPEN) return
                    ws.send(JSON.stringify({ type: 'auth', id, token, dpop: proof.proof }))
                }).catch(() => setStatusNotice('Secure AI authentication could not be established.'))
            }
            ws.onclose = () => {
                setIsConnected(false)
                socketRef.current = null
                if (!shouldReconnectRef.current) return
                setStatusNotice('Connection lost. Reconnecting…')
                reconnectTimerRef.current = setTimeout(connect, 2000)
            }
            ws.onerror = () => setIsConnected(false)
            ws.onmessage = (event) => {
                try {
                    const message = JSON.parse(event.data) as GptSocketMessage & { type?: string }
                    if (message.type === 'auth_ok') {
                        setIsConnected(true)
                        return
                    }
                    if (message.type === 'auth_error') {
                        setIsConnected(false)
                        setStatusNotice(message.error || 'Secure AI authentication failed.')
                        return
                    }
                    handleSocketMessageRef.current(message)
                } catch (error) {
                    console.error('Invalid AI socket payload', error)
                }
            }
        }
        connect()
        return () => {
            shouldReconnectRef.current = false
            if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
            socketRef.current?.close()
        }
    }, [handleSocketMessageRef, reconnectTimerRef, setIsConnected, setStatusNotice, shouldReconnectRef, socketRef, state.isAuthenticated])
}
