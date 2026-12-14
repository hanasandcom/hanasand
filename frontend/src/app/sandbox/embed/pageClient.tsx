'use client'

import { useEffect, useRef, useState } from 'react'
import { BrowserControlSocket } from '../_browser/browser/controlSocket'
import { ensureBrowserIdentitySession } from '../_browser/browser/browserSession'
import {
    activeBrowserBrokerBase,
    brokerUrlForSession,
    normalizeTarget,
    sessionId,
    streamUrlForPath,
} from '../_browser/browser/browserSetup'
import { inferNetwork } from '../_browser/browser/browserValues'
import { getOrCreateBrowserClientId } from '../_browser/browser/browserClientId'

type EmbeddedRequest = { target: string; timeoutSeconds: number; tabId: string }

export default function EmbeddedBrowserClient() {
    const [request, setRequest] = useState<EmbeddedRequest | null>(null)
    const [streamUrl, setStreamUrl] = useState('')
    const [status, setStatus] = useState('Loading page…')
    const streamRef = useRef<HTMLIFrameElement | null>(null)

    useEffect(() => {
        const params = new URLSearchParams(window.location.search)
        const target = normalizeTarget(params.get('target') || '')
        if (!target) { setStatus('No page selected.'); return }
        const timeout = Number(params.get('timeoutSeconds'))
        setRequest({
            target,
            timeoutSeconds: Number.isFinite(timeout) && timeout > 0 ? timeout : 600,
            tabId: params.get('tabId') || 'tab-1',
        })
    }, [])

    useEffect(() => {
        if (!request) return
        let disposed = false
        let socket: BrowserControlSocket | null = null
        const queuedCommands: Record<string, unknown>[] = []
        const onParentMessage = (event: MessageEvent) => {
            if (event.origin !== window.location.origin || event.source !== window.parent) return
            if (event.data?.channel !== 'hanasand-browser-session' || !event.data?.command) return
            const command = event.data.command as Record<string, unknown>
            if (!['new_tab', 'select_tab', 'close_tab'].includes(String(command.type))) return
            if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(command))
            else if (queuedCommands.length < 32) queuedCommands.push(command)
        }
        window.addEventListener('message', onParentMessage)
        const runId = sessionId()
        const resumeToken = crypto.randomUUID()
        setStatus('Connecting…')

        void ensureBrowserIdentitySession().then(session => {
            if (disposed) return
            const durationSeconds = session?.user?.id
                ? Math.min(request.timeoutSeconds, 28_800)
                : Math.min(request.timeoutSeconds, 600)
            socket = new BrowserControlSocket(brokerUrlForSession(activeBrowserBrokerBase(), runId), resumeToken)
            socket.onopen = () => socket?.send(JSON.stringify({
                type: 'start',
                resumeToken,
                sessionId: runId,
                tabId: request.tabId,
                network: inferNetwork(request.target),
                target: request.target,
                durationSeconds: Math.max(60, durationSeconds),
                profileTools: [],
                userAgent: navigator.userAgent,
                width: Math.min(1280, Math.max(320, window.innerWidth)),
                height: Math.min(720, Math.max(320, window.innerHeight)),
                locale: navigator.language || 'en-US',
                timezoneId: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
                platform: navigator.platform || 'Unknown',
                clientId: getOrCreateBrowserClientId(),
            }))
            window.parent.postMessage({ channel: 'hanasand-browser-session', type: 'ready' }, window.location.origin)
            for (const command of queuedCommands.splice(0)) socket?.send(JSON.stringify(command))
            socket.onmessage = event => {
                if (typeof event.data !== 'string') return
                try {
                    const message = JSON.parse(event.data) as { type?: string; streamUrl?: string; message?: string }
                    if (message.type === 'stream_ready' && typeof message.streamUrl === 'string') {
                        setStreamUrl(streamUrlForPath(message.streamUrl))
                        setStatus('')
                    } else if (message.type === 'ended') {
                        setStatus(message.message || 'This page is unavailable.')
                    }
                } catch { /* Ignore non-JSON broker messages. */ }
            }
            socket.onerror = () => { if (!disposed) setStatus('Reconnecting…') }
            socket.onreconnecting = () => { if (!disposed) setStatus('Reconnecting…') }
            socket.onclose = () => { if (!disposed) setStatus('Browser session ended.') }
        }).catch(error => {
            if (!disposed) setStatus(error instanceof Error ? error.message : 'Could not open this page.')
        })

        return () => {
            disposed = true
            window.removeEventListener('message', onParentMessage)
            socket?.close()
        }
    }, [request])

    return <main className='h-dvh w-full overflow-hidden bg-ui-canvas'>
        {streamUrl ? <iframe
            ref={streamRef}
            src={streamUrl}
            title={request ? `Browser page: ${new URL(request.target).hostname}` : 'Browser page'}
            className='h-full w-full border-0 bg-ui-canvas'
            allow='autoplay; clipboard-read; clipboard-write; fullscreen'
            sandbox='allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-popups allow-downloads'
        /> : <div role='status' className='grid h-full place-items-center p-4 text-center text-xs text-ui-muted'>{status}</div>}
    </main>
}
