import { browserControls, type BrowserControls } from './browserControls'
import { useCallback, useEffect, useState } from 'react'
import type { WorkbenchState } from './useWorkbenchState'

export type BrowserInput = { type: 'approve' | 'decline', id: string }
    | { type: 'pause' | 'resume' | 'restore' | 'select' | 'close' | 'back' | 'forward' | 'reload' }
    | { type: 'resize', width: number, height: number }
    | { type: 'navigate' | 'new_tab', url: string }
    | { type: 'click' | 'move', x: number, y: number } | { type: 'scroll', x: number, y: number, deltaY: number }
    | { type: 'key', key: string } | { type: 'text', text: string }
type Frame = { image: string, width: number, height: number }
export type BrowserPage = BrowserControls & {
    conversationId: string, assistantMessageId: string, toolId: string, browserId: string, title: string, host: string,
    url?: string, restore?: string, notice?: string, live: boolean, frame?: Frame, lastUpdate: number, favicon?: string
    manual?: boolean, dismissed?: boolean, timeline?: string[],
    cursor?: { x: number, y: number, clicked: boolean, source: 'ai' | 'user' }
}

export function applyBrowserEvent(pages: BrowserPage[], event: GptSocketMessage, now = Date.now()) {
    const { conversationId, toolId, browser } = event
    if (event.type === 'browser_notice') return pages.map(page =>
        page.browserId === event.browserId && page.conversationId === conversationId && page.toolId === toolId
            ? { ...page, notice: event.error?.slice(0, 100) } : page)
    const assistantMessageId = event.assistantMessageId || event.turnId
    if (!conversationId || !assistantMessageId || !toolId || !browser || !browser.id
        || ![conversationId, assistantMessageId, toolId, browser.id].every(id => typeof id === 'string' && id.length <= 180)
        || !['live', 'closed'].includes(browser.state)) return pages
    const previous = pages.find(page => page.conversationId === conversationId && page.assistantMessageId === assistantMessageId
        && page.browserId === browser.id && page.toolId === toolId)
    const frame = browser.frame
    if (frame && (frame.encoding !== 'jpeg' || typeof frame.image !== 'string' || frame.image.length > 262144
        || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(frame.image)
        || ![frame.width, frame.height].every(n => Number.isInteger(n) && n > 0 && n <= 8192))) return pages
    const { cursor, favicon } = browser
    const size = frame || previous?.frame
    const validCursor = cursor && size && Number.isFinite(cursor.x) && Number.isFinite(cursor.y)
        && cursor.x >= 0 && cursor.x <= size.width && cursor.y >= 0 && cursor.y <= size.height
        && (cursor.source === 'ai' || cursor.source === 'user')
    const icon = typeof favicon === 'string' && favicon.length <= 32768
        && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(favicon) ? favicon : undefined
    const activity = browser.activity?.slice(0, 160)
    const prior = previous?.timeline || []
    const page: BrowserPage = {
        timeline: activity && activity !== prior.at(-1) ? [...prior.slice(-7), activity] : prior,
        ...browserControls(browser, previous),
        restore: browser.restore || previous?.restore,
        url: typeof browser.url === 'string' ? browser.url.slice(0, 2048) : previous?.url,
        favicon: icon || (!browser.host || previous?.host === browser.host ? previous?.favicon : undefined),
        cursor: validCursor ? { x: cursor.x, y: cursor.y, clicked: cursor.clicked === true, source: cursor.source } : undefined,
        conversationId, assistantMessageId, toolId, browserId: browser.id,
        title: typeof browser.title === 'string' && browser.title ? browser.title.slice(0, 160) : previous?.title || '',
        host: typeof browser.host === 'string' && browser.host ? browser.host.slice(0, 255) : previous?.host || '',
        live: browser.state === 'live', lastUpdate: now,
        frame: frame ? { image: frame.image, width: frame.width, height: frame.height } : previous?.frame,
    }
    if (!previous && !page.live) return pages
    if (previous?.dismissed) return pages
    if (previous) return pages.map(item => item === previous ? page : item)
    return [...pages, page]
}

export function useLiveBrowser(state: WorkbenchState) {
    const [pages, setPages] = useState<BrowserPage[]>([])
    const { socketRef, currentUserId, isAuthenticated, isConnected } = state
    useEffect(() => { setPages([]) }, [currentUserId, isAuthenticated])
    useEffect(() => {
        if (!isConnected) setPages(rows => rows.map(page => ({ ...page, live: false })))
    }, [isConnected])
    useEffect(() => {
        const id = setInterval(() => {
            const cutoff = Date.now() - 120000
            setPages(rows => rows.some(page => !page.live && (!page.restore || page.dismissed) && page.lastUpdate < cutoff)
                ? rows.filter(page => page.live || (page.restore && !page.dismissed) || page.lastUpdate >= cutoff) : rows)
        }, 10000)
        return () => clearInterval(id)
    }, [])
    const storageKey = currentUserId && isAuthenticated ? 'browser-tabs:' + currentUserId : null
    const { activeConversationId, conversationDraftRestored } = state
    useEffect(() => {
        const socket = socketRef.current
        if (!isConnected || !storageKey || !conversationDraftRestored || !activeConversationId || socket?.readyState !== WebSocket.OPEN) return
        try {
            const entries = JSON.parse(localStorage.getItem(storageKey) || '[]')
            if (Array.isArray(entries)) for (const entry of entries.filter(row => row.conversationId === activeConversationId)) {
                const { conversationId, assistantMessageId, toolId, browserId, restore } = entry
                socket.send(JSON.stringify({ conversationId, assistantMessageId, toolId, browserId, restore, type: 'browser_resume' }))
            }
        } catch { /* Session storage may be unavailable. */ }
    }, [isConnected, socketRef, storageKey, activeConversationId, conversationDraftRestored])
    const saved = JSON.stringify(pages.filter(page => page.live && page.restore).map(({ conversationId, assistantMessageId, toolId, browserId, restore }) =>
        ({ conversationId, assistantMessageId, toolId, browserId, restore })))
    useEffect(() => {
        if (!storageKey || !isConnected || saved === '[]') return
        try {
            const entries = JSON.parse(localStorage.getItem(storageKey) || '[]')
            const updates: BrowserPage[] = JSON.parse(saved)
            const keep = entries.filter((row: BrowserPage) => !updates.some(item => item.browserId === row.browserId))
            localStorage.setItem(storageKey, JSON.stringify([...keep.slice(-50), ...updates]))
        } catch { /* Private browsing. */ }
    }, [saved, storageKey, isConnected])
    const receive = useCallback((event: GptSocketMessage) => {
        const now = Date.now()
        setPages(rows => applyBrowserEvent(rows, event, now))
    }, [])
    const send = useCallback((page: BrowserPage, input: BrowserInput) => {
        const socket = socketRef.current
        if ((!page.live && input.type !== 'close' && input.type !== 'restore') || !socket || socket.readyState !== WebSocket.OPEN) return false
        const { conversationId, assistantMessageId, toolId, browserId } = page
        if (input.type === 'restore') {
            setPages(rows => rows.map(row => row.browserId === browserId ? { ...row, dismissed: false } : row))
            socket.send(JSON.stringify({ type: 'browser_resume', conversationId, assistantMessageId, toolId, browserId, restore: page.restore }))
            return true
        }
        if (input.type === 'close') {
            setPages(rows => rows.map(row => row.browserId === browserId ? { ...row, live: false, dismissed: true, frame: undefined, lastUpdate: Date.now() } : row))
            if (storageKey) try {
                const entries = JSON.parse(localStorage.getItem(storageKey) || '[]')
                localStorage.setItem(storageKey, JSON.stringify(entries.filter((row: BrowserPage) => row.browserId !== browserId)))
            } catch { /* Private browsing. */ }
        }
        socket.send(JSON.stringify({ type: 'browser_input', conversationId, assistantMessageId, toolId, browserId, input }))
        return true
    }, [socketRef, storageKey])
    return { pages, receive, send }
}
export type LiveBrowser = ReturnType<typeof useLiveBrowser>
