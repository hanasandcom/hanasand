import { useEffect } from 'react'
import config from '@/config'
import { createWorkbenchSocket } from './workbenchSocket'
import type { WorkbenchState } from './useWorkbenchState'
import { getCookie } from '@/utils/cookies/cookies'
import { createDeviceProof } from '@/utils/auth/deviceProof'
import { refreshClientSession } from '@/utils/auth/refreshClientSession'
import { isWorkbenchAuthenticationFailure, recoverWorkbenchSession } from './sessionRecovery'

export function useWorkbenchConnection(state: WorkbenchState) {
    const {
        socketRef, reconnectTimerRef, shouldReconnectRef, setIsConnected,
        setStatusNotice, setIsSessionRecoveryPending, handleSocketMessageRef,
    } = state
    useEffect(() => {
        if (!state.workspaceLoaded) return
        shouldReconnectRef.current = true
        let disposed = false
        const endpoints = [...new Set([
            `${config.url.api_client_wss}/client/ws/gpt${state.isAuthenticated ? '' : '?guest=1'}`,
            `${config.url.api_client_wss_fallback}/client/ws/gpt${state.isAuthenticated ? '' : '?guest=1'}`,
        ])]
        let endpointAttempt = 0
        let failureCount = 0
        let sessionRecoveryInProgress = false
        let refreshedSessionRetryPending = false
        let lastConnectionSessionCheck = 0
        let noticeTimer: ReturnType<typeof setTimeout> | undefined
        const clearNoticeTimer = () => { if (noticeTimer) clearTimeout(noticeTimer); noticeTimer = undefined }
        const redirectToSignIn = () => {
            if (typeof window === 'undefined') return
            window.location.assign(`/login?path=${encodeURIComponent(`${window.location.pathname}${window.location.search}`)}&expired=true`)
        }
        const connect = () => {
            if (!shouldReconnectRef.current) return
            const ws = createWorkbenchSocket(endpoints[endpointAttempt % endpoints.length])
            endpointAttempt += 1
            socketRef.current = ws
            let reconnectScheduled = false
            let authenticationBlocked = false
            let authRecoveryStarted = false
            let authAccepted = false
            let authTimeout: ReturnType<typeof setTimeout> | undefined
            const clearAuthTimeout = () => { if (authTimeout) clearTimeout(authTimeout); authTimeout = undefined }
            const recoverSession = () => {
                recoverWorkbenchSession({
                    authenticated: state.isAuthenticated, disposed: () => disposed, alreadyStarted: authRecoveryStarted,
                    start: () => { authRecoveryStarted = true },
                    setInProgress: value => { sessionRecoveryInProgress = value },
                    setBlocked: value => { authenticationBlocked = value }, clearAuthTimeout,
                    setConnected: setIsConnected, setPending: setIsSessionRecoveryPending,
                    setNotice: setStatusNotice, close: () => { if (ws.readyState === WebSocket.OPEN) ws.close() },
                    scheduleReconnect, redirectToSignIn,
                    onRefreshed: () => {
                        if (!refreshedSessionRetryPending) failureCount = 0
                        refreshedSessionRetryPending = true
                    },
                })
            }
            const scheduleReconnect = () => {
                if (disposed || reconnectScheduled || authenticationBlocked || !shouldReconnectRef.current) return
                reconnectScheduled = true
                setIsConnected(false)
                if (!sessionRecoveryInProgress && !noticeTimer) {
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
            const checkSessionAfterUnverifiedClose = () => {
                if (reconnectScheduled || disposed) return
                if (!state.isAuthenticated || failureCount < 2 || authRecoveryStarted || Date.now() - lastConnectionSessionCheck < 30_000) {
                    scheduleReconnect()
                    return
                }
                authRecoveryStarted = true
                authenticationBlocked = true
                sessionRecoveryInProgress = true
                lastConnectionSessionCheck = Date.now()
                setIsConnected(false)
                setIsSessionRecoveryPending(true)
                void refreshClientSession().then(result => {
                    if (disposed || (socketRef.current && ws !== socketRef.current)) return
                    setIsSessionRecoveryPending(false)
                    sessionRecoveryInProgress = false
                    if (result === 'expired') return redirectToSignIn()
                    authenticationBlocked = false
                    if (result === 'refreshed') failureCount = 0
                    scheduleReconnect()
                })
            }
            const openTimeout = setTimeout(() => {
                if (ws.readyState === WebSocket.CONNECTING) ws.close()
                if (authAccepted) scheduleReconnect()
                else checkSessionAfterUnverifiedClose()
            }, 8000)
            ws.onopen = () => {
                clearTimeout(openTimeout)
                if (ws !== socketRef.current || !shouldReconnectRef.current) { ws.close(); return }
                if (!state.isAuthenticated) {
                    setIsSessionRecoveryPending(false)
                    setIsConnected(true)
                    setStatusNotice(null)
                    clearNoticeTimer()
                    return
                }
                const token = getCookie('access_token') || ''
                const id = getCookie('id') || ''
                if (!token || !id) {
                    redirectToSignIn()
                    return
                }
                const expiresAt = Date.parse(getCookie('session_expires_at') || '')
                if (Number.isFinite(expiresAt) && expiresAt <= Date.now() + 30_000) {
                    recoverSession()
                    return
                }
                authTimeout = setTimeout(() => {
                    if (ws !== socketRef.current || ws.readyState !== WebSocket.OPEN) return
                    recoverSession()
                }, 7000)
                const proofUrl = ws.url.replace(/^ws/, 'http').replace(/^http:/, 'https:')
                void createDeviceProof(token, 'GET', proofUrl).then(proof => {
                    if (disposed || ws !== socketRef.current || authRecoveryStarted || ws.readyState !== WebSocket.OPEN) return
                    ws.send(JSON.stringify({ type: 'auth', id, token, dpop: proof.proof }))
                }).catch(() => {
                    clearAuthTimeout()
                    if (ws !== socketRef.current) return
                    recoverSession()
                })
            }
            ws.onclose = () => {
                clearTimeout(openTimeout)
                clearAuthTimeout()
                if (ws !== socketRef.current) return
                setIsConnected(false)
                socketRef.current = null
                if (authAccepted) scheduleReconnect()
                else checkSessionAfterUnverifiedClose()
            }
            ws.onerror = () => {
                if (ws !== socketRef.current) return
                setIsConnected(false)
                if (ws.readyState === WebSocket.CLOSED) {
                    if (authAccepted) scheduleReconnect()
                    else checkSessionAfterUnverifiedClose()
                }
            }
            ws.onmessage = (event) => {
                if (ws !== socketRef.current) return
                try {
                    const message = JSON.parse(event.data) as GptSocketMessage & { type?: string }
                    if (message.type === 'auth_ok') {
                        authAccepted = true
                        clearAuthTimeout()
                        failureCount = 0
                        sessionRecoveryInProgress = false
                        refreshedSessionRetryPending = false
                        setIsSessionRecoveryPending(false)
                        setIsConnected(true)
                        setStatusNotice(null)
                        clearNoticeTimer()
                        return
                    }
                    if (!state.isAuthenticated && String(message.type) === 'guest_ready') failureCount = 0
                    if (message.type === 'auth_error' || isWorkbenchAuthenticationFailure(message)) {
                        clearAuthTimeout()
                        clearNoticeTimer()
                        recoverSession()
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
            disposed = true
            shouldReconnectRef.current = false
            clearNoticeTimer()
            if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current)
            reconnectTimerRef.current = null
            socketRef.current?.close()
            socketRef.current = null
        }
    }, [
        handleSocketMessageRef, reconnectTimerRef, setIsConnected,
        setIsSessionRecoveryPending, setStatusNotice, shouldReconnectRef,
        socketRef, state.isAuthenticated, state.workspaceLoaded,
    ])
}
