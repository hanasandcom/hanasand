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
        const endpoints = [...new Set([
            `${config.url.api_client_wss}/client/ws/gpt${state.isAuthenticated ? '' : '?guest=1'}`,
            `${config.url.api_client_wss_fallback}/client/ws/gpt${state.isAuthenticated ? '' : '?guest=1'}`,
        ])]
        let endpointAttempt = 0
        let failureCount = 0
        let noticeTimer: ReturnType<typeof setTimeout> | undefined
        const connect = () => {
            if (!shouldReconnectRef.current) return
            const ws = createWorkbenchSocket(endpoints[endpointAttempt % endpoints.length])
            endpointAttempt += 1
            socketRef.current = ws
            let reconnectScheduled = false
            let authenticationBlocked = false
            let authTimeout: ReturnType<typeof setTimeout> | undefined
            const scheduleReconnect = () => {
                if (reconnectScheduled || authenticationBlocked || !shouldReconnectRef.current) return
                reconnectScheduled = true
                setIsConnected(false)
                if (!noticeTimer) {
                    noticeTimer = setTimeout(() => {
                        noticeTimer = undefined
                        if (shouldReconnectRef.current) setStatusNotice('Connection lost. Reconnecting…')
                    }, 2500)
                }
                if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
                const delay = Math.min(1000 * 2 ** failureCount++, 10000)
                reconnectTimerRef.current = setTimeout(() => {
                    reconnectTimerRef.current = null
                    connect()
                }, delay)
            }
            const openTimeout = setTimeout(() => {
                if (ws.readyState === WebSocket.CONNECTING) ws.close()
                scheduleReconnect()
            }, 8000)
            ws.onopen = () => {
                clearTimeout(openTimeout)
                if (ws !== socketRef.current || !shouldReconnectRef.current) { ws.close(); return }
                const token = getCookie('access_token') || ''
                const id = getCookie('id') || ''
                if (!state.isAuthenticated) {
                    failureCount = 0
                    setIsConnected(true)
                    setStatusNotice(null)
                    clearTimeout(noticeTimer)
                    noticeTimer = undefined
                    return
                }
                if (!token || !id) {
                    authenticationBlocked = true
                    setStatusNotice('Sign in again to connect securely to AI.')
                    ws.close()
                    return
                }
                authTimeout = setTimeout(() => {
                    if (ws !== socketRef.current || ws.readyState !== WebSocket.OPEN) return
                    setStatusNotice('AI sign-in timed out. Reconnecting…')
                    setIsConnected(false)
                    ws.close()
                    scheduleReconnect()
                }, 7000)
                const proofUrl = ws.url.replace(/^ws/, 'http').replace(/^http:/, 'https:')
                void createDeviceProof(token, 'GET', proofUrl).then(proof => {
                    if (ws.readyState !== WebSocket.OPEN) return
                    ws.send(JSON.stringify({ type: 'auth', id, token, dpop: proof.proof }))
                }).catch(() => {
                    if (authTimeout) clearTimeout(authTimeout)
                    authTimeout = undefined
                    if (ws !== socketRef.current) return
                    authenticationBlocked = true
                    setStatusNotice('Secure AI authentication could not be established.')
                    ws.close()
                })
            }
            ws.onclose = () => {
                clearTimeout(openTimeout)
                if (authTimeout) clearTimeout(authTimeout)
                authTimeout = undefined
                if (ws !== socketRef.current) return
                setIsConnected(false)
                socketRef.current = null
                scheduleReconnect()
            }
            ws.onerror = () => {
                if (ws !== socketRef.current) return
                setIsConnected(false)
                if (ws.readyState === WebSocket.CLOSED) scheduleReconnect()
            }
            ws.onmessage = (event) => {
                if (ws !== socketRef.current) return
                try {
                    const message = JSON.parse(event.data) as GptSocketMessage & { type?: string }
                    if (message.type === 'auth_ok') {
                        if (authTimeout) clearTimeout(authTimeout)
                        authTimeout = undefined
                        failureCount = 0
                        setIsConnected(true)
                        setStatusNotice(null)
                        clearTimeout(noticeTimer)
                        noticeTimer = undefined
                        return
                    }
                    if (message.type === 'auth_error') {
                        if (authTimeout) clearTimeout(authTimeout)
                        authTimeout = undefined
                        authenticationBlocked = true
                        setIsConnected(false)
                        setStatusNotice(message.error || 'Secure AI authentication failed.')
                        clearTimeout(noticeTimer)
                        noticeTimer = undefined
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
            if (noticeTimer) clearTimeout(noticeTimer)
            noticeTimer = undefined
            if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
            reconnectTimerRef.current = null
            socketRef.current?.close()
        }
    }, [handleSocketMessageRef, reconnectTimerRef, setIsConnected, setStatusNotice, shouldReconnectRef, socketRef, state.isAuthenticated])
}
