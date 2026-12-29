'use client'

import { useDock } from './browserDock'
import { useCallback, useEffect, useRef, useState } from 'react'
import { activeBrowserBrokerBase } from '@/app/sandbox/_browser/browser/browserSetup'
import { getOrCreateBrowserClientId } from '@/app/sandbox/_browser/browser/browserClientId'
import { BrowserPages } from './chat/browserPages'
import { WorkspaceOpenBrowserForm } from './workspaceOpenBrowserForm'
import type { BrowserPage, LiveBrowser } from './workbench/liveBrowser'

type Tab = { socket: WebSocket, stop: (error?: string) => void, history: string[], index: number }
export function WorkspaceBrowserPanel({ conversationId, isAuthenticated, browser, visible }: {
    conversationId: string, isAuthenticated: boolean, browser?: LiveBrowser, visible: boolean
}) {
    const [local, setLocal] = useState<BrowserPage[]>([])
    const tabs = useRef(new Map<string, Tab>())
    const [focusTab, focus] = useState('')
    const [error, setError] = useState('')
    const [pending, setPending] = useState(0)
    const chat = browser?.pages.filter(page => page.conversationId === conversationId && page.live) || []
    const pages = [...chat, ...local]
    const setBrowsing=useDock()?.setBrowsing
    const showing=visible && pages.length>0
    useEffect(()=>{setBrowsing?.(showing)},[showing,setBrowsing])
    useEffect(() => {
        const current = tabs.current
        return () => { for (const tab of current.values()) tab.stop() }
    }, [])
    const open = useCallback((url: string) => {
        const id = crypto.randomUUID()
        const target = new URL(url)
        if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password) throw new Error('Enter a public website address.')
        const clientId = getOrCreateBrowserClientId()
        const socket = new WebSocket(activeBrowserBrokerBase() + '/regular-' + id)
        setError('')
        setPending(n => n + 1)
        let ready = false
        const timer = window.setTimeout(() => stop('No browser frame received. Try again.'), 20000)
        function stop(reason?: string) {
            if (!tabs.current.delete(id)) return
            clearTimeout(timer)
            if (!ready) setPending(n => n - 1)
            if (reason) setError(reason)
            setLocal(rows => rows.filter(row => row.browserId !== id))
            if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'end' }))
            socket.close()
        }
        const tab: Tab = { socket, stop, history: [], index: -1 }
        tabs.current.set(id, tab)
        socket.onopen = () => socket.send(JSON.stringify({ type: 'start', transport: 'frames', network: 'regular',
            target: target.href, clientId, chatId: conversationId, width: 1280, height: 800, durationSeconds: isAuthenticated ? 28800 : 600 }))
        socket.onclose = () => stop('Browser disconnected. Open the address again.')
        socket.onmessage = event => {
            if (!tabs.current.has(id)) return
            let data
            try { data = JSON.parse(event.data) } catch { return }
            if (['error', 'ended', 'navigation_error'].includes(data?.type)) return stop(String(data.message || 'Browser session ended.').slice(0, 200))
            if (!['frame', 'live_frame'].includes(data?.type)) return
            const { image, width, height } = data
            if (typeof image !== 'string' || !image.startsWith('/9j/') || image.length > 4000000 ||
                ![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 8192)) return
            let address
            try { address = new URL(data.url) } catch { return }
            if (!['http:', 'https:'].includes(address.protocol)) return
            if (!ready) {
                clearTimeout(timer)
                ready = true
                focus(JSON.stringify([id, id]))
                setPending(n => n - 1)
            }
            if (tab.history[tab.index] !== address.href) tab.history.splice(++tab.index, Infinity, address.href)
            const page: BrowserPage = { conversationId, assistantMessageId: id, browserId: id, toolId: id,
                title: String(data.title || address.hostname).slice(0,160), host: address.hostname, url: address.href,
                manual: true, live: true, frame: { image, width, height }, lastUpdate: Date.now() }
            setLocal(rows => rows.some(row => row.browserId === id) ? rows.map(row => row.browserId === id ? page : row) : [...rows, page])
        }
    }, [conversationId, isAuthenticated])
    const send = useCallback<LiveBrowser['send']>((page, input) => {
        const tab = tabs.current.get(page.browserId)
        if (!tab) return browser?.send(page, input) || false
        if (input.type === 'close') { tab.stop(); return true }
        if (input.type === 'new_tab') { open(input.url); return true }
        if (tab.socket.readyState !== WebSocket.OPEN) return false
        const post = (command: object) => { tab.socket.send(JSON.stringify(command)); return true }
        switch (input.type) {
            case 'select': return true
            case 'navigate': return post({ type: 'navigate', target: input.url })
            case 'back': case 'forward': case 'reload': {
                const index = tab.index + (input.type === 'back' ? -1 : input.type === 'forward' ? 1 : 0)
                if (!tab.history[index]) return true
                tab.index = index
                return post({ type: 'navigate', target: tab.history[index] })
            }
            case 'move': return post({ ...input, type: 'pointer', event: 'pointermove' })
            case 'scroll': return post({ ...input, type: 'wheel' })
            case 'text': return post({ ...input, type: 'insert_text' })
            case 'resize': case 'click': case 'key': return post(input)
            default: return false
        }
    }, [browser?.send, open])
    return <section aria-label='Browser tabs' className='flex h-full min-w-0 flex-col gap-2'>
        {!pages.length && <WorkspaceOpenBrowserForm onOpenUrl={open} canOpen />}
        {pending > 0 && <div role='status' className='text-xs text-ui-muted'>Connecting…</div>}
        {error && <div role='alert' className='text-xs text-ui-danger'>{error}</div>}
        {visible && pages.length > 0 && <BrowserPages docked focusTab={focusTab} pending conversationId={conversationId}
            messageId={pages[pages.length - 1].assistantMessageId} browser={{ pages, send, receive: browser?.receive || (() => {}) }} />}
    </section>
}
