import { randomUUID } from 'node:crypto'
import WebSocket from 'ws'
import type { BrowserTaskAction } from './browserTaskActions.ts'

type BrowserRunnerOptions = {
    url: URL
    actorId: string
    clientId?: string
    chatId?: string
    authorization?: string
    cookie?: string
    timeoutMs: number
    actions?: BrowserTaskAction[]
    emit: (event: 'progress' | 'snapshot', data: Record<string, unknown>) => void
    socketFactory?: (url: string, options: WebSocket.ClientOptions) => WebSocket
}

type BrowserRunResult = {
    ok: boolean
    status: number
    statusText: string
    elapsed_ms: number
    url: string
    title: string
    textExcerpt: string
    screenshotPath: null
    screenshot: { encoding: 'jpeg'; image: string; width: number; height: number } | null
    consoleMessages: string[]
    pageErrors: string[]
    downloadedFiles: Array<{ fileName: string, textContent: string }>
}

export async function runIsolatedBrowserTask({
    url, actorId, clientId, chatId, authorization, cookie, timeoutMs, actions = [], emit, socketFactory,
}: BrowserRunnerOptions): Promise<BrowserRunResult> {
    const started = performance.now()
    const browserApi = (process.env.HANASAND_BROWSER_API_INTERNAL_URL || 'ws://browser-api:8080').replace(/\/$/, '')
    const runId = `regular-${randomUUID()}`
    const headers: Record<string, string> = {}
    const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
        || cookieToken(cookie, 'access_token')
        || cookieToken(cookie, 'browser_access_token')
    if (bearer) headers.authorization = `Bearer ${bearer}`
    if (actorId) headers.id = actorId

    const socketAddress = `${browserApi}/ws/browser/${runId}`
    const socketOptions = { headers, handshakeTimeout: 8000, maxPayload: 2 * 1024 * 1024 }
    const socket = socketFactory
        ? socketFactory(socketAddress, socketOptions)
        : new WebSocket(socketAddress, socketOptions)
    const deadline = Date.now() + timeoutMs
    let currentUrl = url.toString()
    let title = ''
    let textExcerpt = ''
    let status = 0
    let statusText = ''
    let latestScreenshot: BrowserRunResult['screenshot'] = null
    let lastEmittedFrameAt = 0
    let emittedFrameCount = 0
    let actionIndex = 0
    let actionSequenceStarted = false
    let lastActionAt = 0
    let lastFrameAt = 0
    let admissionError: string | undefined
    let actionTimer: ReturnType<typeof setTimeout> | undefined
    const pageErrors: string[] = []
    const consoleMessages: string[] = []
    const downloadedFiles = new Map<string, { fileName: string, textContent: string }>()
    let finished = false
    let resolveResult: ((value: BrowserRunResult) => void) | undefined
    let rejectResult: ((reason: Error) => void) | undefined

    const result = new Promise<BrowserRunResult>((resolve, reject) => {
        resolveResult = resolve
        rejectResult = reject
    })
    const finish = (ok: boolean, error?: string) => {
        if (finished) return
        finished = true
        clearTimeout(actionTimer)
        if (error) pageErrors.push(error)
        try {
            if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'end' }))
            socket.close()
        } catch { /* Socket is already closed. */ }
        resolveResult?.({
            ok,
            status,
            statusText,
            elapsed_ms: Math.round(performance.now() - started),
            url: currentUrl,
            title,
            textExcerpt,
            screenshotPath: null,
            screenshot: latestScreenshot,
            consoleMessages: consoleMessages.slice(0, 20),
            pageErrors: pageErrors.slice(0, 20),
            downloadedFiles: [...downloadedFiles.values()],
        })
    }
    const timeout = setTimeout(() => finish(
        Boolean(latestScreenshot),
        latestScreenshot ? undefined : 'Isolated browser did not capture a page frame before timeout.'
    ), timeoutMs)

    const runNextAction = () => {
        if (finished) return
        const action = actions[actionIndex]
        if (!action) {
            if (actions.length && latestScreenshot) {
                actionTimer = setTimeout(() => {
                    if (lastFrameAt >= lastActionAt) finish(true)
                }, 1100)
            }
            return
        }
        actionIndex += 1
        const label = `Scrolling ${safeHost(currentUrl)} (${actionIndex}/${actions.length})`
        emit('progress', { stage: 'scrolling', url: currentUrl, label })
        if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'wheel', x: 640, y: 400, deltaX: 0, deltaY: action.deltaY }))
            lastActionAt = Date.now()
        }
        actionTimer = setTimeout(runNextAction, 1100)
    }

    socket.on('open', () => {
        socket.send(JSON.stringify({
            type: 'start',
            target: url.toString(),
            network: 'regular',
            clientId: clientId || `ai-${randomUUID()}`,
            ...(chatId ? { chatId } : {}),
            durationSeconds: Math.max(60, Math.ceil(timeoutMs / 1000) + 5),
            width: 1280,
            height: 800,
        }))
        emit('progress', { stage: 'connecting', url: currentUrl, label: `Starting isolated browser for ${url.hostname}` })
    })
    socket.on('message', raw => {
        let event: Record<string, unknown>
        try { event = JSON.parse(raw.toString()) as Record<string, unknown> } catch { return }
        const type = event.type
        const eventUrl = typeof event.url === 'string' ? event.url : typeof event.target === 'string' ? event.target : ''
        if (eventUrl) currentUrl = eventUrl
        if (type === 'ready') {
            emit('progress', { stage: 'ready', url: currentUrl, label: `Browser opened ${new URL(currentUrl).hostname}` })
            if (actions.length && !actionSequenceStarted) {
                actionSequenceStarted = true
                runNextAction()
            }
        } else if (type === 'status') {
            const state = typeof event.state === 'string' ? event.state : 'working'
            admissionError = messageForAdmissionState(state) || admissionError
            emit('progress', { stage: state, url: currentUrl, label: labelForBrowserState(state, currentUrl) })
        } else if (type === 'console' && typeof event.text === 'string') {
            consoleMessages.push(event.text.slice(0, 500))
        } else if (type === 'pageerror' && typeof event.message === 'string') {
            pageErrors.push(event.message.slice(0, 500))
        } else if (type === 'downloads') {
            collectDownloadedText(event.networkSummary, downloadedFiles)
        } else if (type === 'frame' || type === 'live_frame') {
            if (typeof event.image !== 'string' || event.image.length > 1_500_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(event.image)) return
            title = typeof event.title === 'string' ? event.title : title
            textExcerpt = typeof (event.evidence as { textExcerpt?: unknown } | undefined)?.textExcerpt === 'string'
                ? String((event.evidence as { textExcerpt: string }).textExcerpt).slice(0, 900)
                : textExcerpt
            latestScreenshot = {
                encoding: 'jpeg',
                image: event.image,
                width: typeof event.width === 'number' ? event.width : 1280,
                height: typeof event.height === 'number' ? event.height : 800,
            }
            lastFrameAt = Date.now()
            if (status === 0) {
                status = 200
                statusText = 'Rendered by isolated browser'
            }
            const now = Date.now()
            if (emittedFrameCount === 0 || now - lastEmittedFrameAt >= 900) {
                emit('snapshot', {
                    stage: 'frame',
                    label: actions.length && lastActionAt && Date.now() - lastActionAt < 1800
                        ? `Page preview after scrolling ${safeHost(currentUrl)}`
                        : `Viewing ${title || safeHost(currentUrl)}`,
                    url: currentUrl,
                    title,
                    textExcerpt,
                    screenshot: latestScreenshot,
                    capturedAt: event.capturedAt,
                    reason: event.reason,
                })
                lastEmittedFrameAt = now
                emittedFrameCount += 1
            }
        } else if (type === 'error') {
            finish(false, typeof event.message === 'string' ? event.message : 'The isolated browser reported an error.')
        } else if (type === 'ended' && !finished) {
            finish(Boolean(latestScreenshot), latestScreenshot ? undefined : admissionError
                || 'Browser session ended before a page frame was captured.')
        }
        if (actions.length && actionIndex === actions.length && lastActionAt
            && lastFrameAt >= lastActionAt && Date.now() - lastActionAt >= 700) {
            finish(true)
        }
        if (!actions.length && latestScreenshot && (type === 'frame' || type === 'live_frame')
            && Date.now() >= deadline - timeoutMs + 2500) {
            finish(true)
        }
    })
    socket.on('error', error => {
        if (!finished) {
            finished = true
            clearTimeout(timeout)
            rejectResult?.(new Error(`Unable to connect to isolated browser: ${error.message}`))
        }
    })
    socket.on('close', () => {
        if (!finished) finish(
            Boolean(latestScreenshot),
            latestScreenshot ? undefined : 'Isolated browser connection closed before a page frame was captured.'
        )
    })

    try {
        return await result
    } finally {
        clearTimeout(timeout)
        clearTimeout(actionTimer)
        if (!finished) {
            finished = true
            try { socket.close() } catch { /* Socket is already closed. */ }
        }
    }
}

function collectDownloadedText(value: unknown, files: Map<string, { fileName: string, textContent: string }>) {
    const downloads = value && typeof value === 'object'
        ? (value as { downloads?: unknown }).downloads
        : null
    if (!Array.isArray(downloads)) return
    let remainingChars = 64_000 - [...files.values()].reduce((sum, file) => sum + file.textContent.length, 0)
    for (const [index, entry] of downloads.entries()) {
        if (!entry || typeof entry !== 'object' || remainingChars <= 0) continue
        const file = entry as { id?: unknown, fileName?: unknown, textContent?: unknown }
        if (typeof file.fileName !== 'string' || typeof file.textContent !== 'string') continue
        const key = typeof file.id === 'string' ? file.id : `${index}:${file.fileName}`
        const existing = files.get(key)
        if (existing) remainingChars += existing.textContent.length
        const textContent = file.textContent.slice(0, remainingChars)
        if (!textContent) continue
        files.set(key, { fileName: file.fileName.slice(0, 200), textContent })
        remainingChars -= textContent.length
    }
}

function messageForAdmissionState(state: string) {
    if (state === 'chat_concurrency_limit') return 'This chat already has ten browser tabs open.'
    if (state === 'concurrency_limit') return 'This user already has fifty browser tabs open.'
    if (state === 'quota_exhausted') return 'This browser identity has reached its daily browser limit.'
    return undefined
}

function safeHost(value: string) {
    try { return new URL(value).hostname } catch { return 'page' }
}

function cookieToken(cookie: string | undefined, name: string) {
    const value = cookie?.split(';').map(part => part.trim()).find(part => part.startsWith(`${name}=`))?.slice(name.length + 1)
    if (!value) return ''
    try { return decodeURIComponent(value) } catch { return value }
}

function labelForBrowserState(state: string, url: string) {
    const host = (() => { try { return new URL(url).hostname } catch { return 'page' } })()
    if (state === 'navigating') return `Navigating to ${host}`
    if (state === 'navigated') return `Opened ${host}`
    if (state === 'domcontentloaded') return `Page content loaded on ${host}`
    if (state === 'loaded') return `Capturing ${host}`
    return `Browsing ${host}`
}
