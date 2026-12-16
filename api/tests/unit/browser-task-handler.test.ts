import { afterEach, expect, mock, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import WebSocket from 'ws'

const realBrowserTaskRunner = await import('../../src/handlers/tools/browserTaskRunner.ts')

let policyCalls = 0
let authenticated = true
let expectedActorId = 'browser-task-test'
let guestQuotaReleases = 0

mock.module('#utils/auth/tokenWrapper.ts', () => ({
    default: async () => ({ valid: authenticated, id: authenticated ? 'browser-task-test' : undefined }),
}))
mock.module('../../src/handlers/tools/agentActionPolicy.ts', () => ({
    applyAgentActionPolicy: async () => {
        policyCalls += 1
        return null
    },
}))
mock.module('../../src/handlers/tools/guestBrowserTaskQuota.ts', () => ({
    isGuestBrowserIdentifier: (value: unknown) => typeof value === 'string'
        && /^[0-9a-f-]{36}$/i.test(value),
    reserveGuestBrowserTask: async () => ({
        acquired: true,
        release: async () => { guestQuotaReleases += 1 },
    }),
}))
const { createBrowserTaskTool } = await import('../../src/handlers/tools/browserTask.ts')
const browserTaskTool = createBrowserTaskTool(async ({ emit, actorId }) => {
    expect(actorId).toBe(expectedActorId)
    emit('progress', { stage: 'navigating', url: 'https://example.com/' })
    emit('snapshot', {
        stage: 'frame', url: 'https://example.com/final', title: 'Rendered page', textExcerpt: 'Rendered text',
        screenshot: { encoding: 'jpeg', image: 'ZmFrZQ==', width: 1280, height: 800 },
    })
    return {
        ok: true, status: 200, statusText: 'Rendered by isolated browser', elapsed_ms: 20,
        url: 'https://example.com/final', title: 'Rendered page', textExcerpt: 'Rendered text',
        screenshotPath: null,
        screenshot: { encoding: 'jpeg', image: 'ZmFrZQ==', width: 1280, height: 800 },
        consoleMessages: [], pageErrors: [], downloadedFiles: [],
    }
})
const guestBrowserTaskTool = createBrowserTaskTool(async ({ actorId, clientId, chatId, authorization, cookie }) => {
    expect(actorId).toBe('')
    expect(clientId).toBe('00000000-0000-4000-8000-000000000002')
    expect(chatId).toBe('00000000-0000-4000-8000-000000000003')
    expect(authorization).toBeUndefined()
    expect(cookie).toBeUndefined()
    return {
        ok: true, status: 200, statusText: 'Rendered by isolated browser', elapsed_ms: 20,
        url: 'https://example.com/', title: 'Guest rendered page', textExcerpt: 'Guest page content',
        screenshotPath: null, screenshot: null, consoleMessages: [], pageErrors: [],
    }
})

afterEach(() => {
    authenticated = true
    expectedActorId = 'browser-task-test'
    policyCalls = 0
    guestQuotaReleases = 0
})

for (const [url, error] of [
    [undefined, 'Missing url.'],
    ['not a URL', 'Invalid url.'],
    ['file:///tmp/page.html', 'Only http and https browser tasks are supported.'],
] as const) {
    test(`browser task rejects ${url ?? 'a missing URL'} before policy evaluation`, async () => {
        policyCalls = 0
        const { statusCode, body } = await runTool({ url })

        expect(statusCode).toBe(400)
        expect(body).toEqual({ error })
        expect(policyCalls).toBe(0)
    })
}

test('anonymous browser tasks require stable browser and chat IDs', async () => {
    authenticated = false
    const { statusCode, body } = await runTool({ url: 'https://example.com/' }, {}, guestBrowserTaskTool)

    expect(statusCode).toBe(401)
    expect(body).toEqual({ error: 'Unauthorized.' })
    expect(policyCalls).toBe(0)
})

test('browser task rejects invalid credentials instead of falling back to guest', async () => {
    authenticated = false
    const { statusCode, body } = await runTool(
        { url: 'https://example.com/' },
        { authorization: 'Bearer stale-token', id: 'browser-task-test' },
    )

    expect(statusCode).toBe(401)
    expect(body).toEqual({ error: 'Unauthorized.' })
    expect(policyCalls).toBe(0)
})

test('guest browser tasks use the anonymous browser ID and release their quota lease', async () => {
    authenticated = false
    const { statusCode, body } = await runTool({
        url: 'https://example.com/',
        conversationId: '00000000-0000-4000-8000-000000000003',
        browserClientId: '00000000-0000-4000-8000-000000000002',
    }, {
        'x-hanasand-browser-client-id': '00000000-0000-4000-8000-000000000002',
        'x-hanasand-browser-chat-id': '00000000-0000-4000-8000-000000000003',
        authorization: 'Bearer expired-token',
        cookie: 'id=guest-conversion; access_token=expired-token',
    }, guestBrowserTaskTool)

    expect(statusCode).toBe(200)
    expect((body as { title?: string }).title).toBe('Guest rendered page')
    expect(guestQuotaReleases).toBe(1)
})

test('isolated runner forwards Identity context and streams changing browser frames', async () => {
    const previousBrowserApi = process.env.HANASAND_BROWSER_API_INTERNAL_URL
    process.env.HANASAND_BROWSER_API_INTERNAL_URL = 'ws://browser-api.internal'
    const emitted: Array<{ name: string; data: Record<string, unknown> }> = []
    const messages: Array<Record<string, unknown>> = []
    let socketAddress = ''
    let socketOptions: WebSocket.ClientOptions | null = null

    class FakeBrowserSocket extends EventEmitter {
        readyState = WebSocket.CONNECTING
        private frameTimer: ReturnType<typeof setInterval> | null = null

        constructor() {
            super()
            setTimeout(() => {
                this.readyState = WebSocket.OPEN
                this.emit('open')
            }, 0)
        }

        send(raw: string) {
            const message = JSON.parse(raw) as Record<string, unknown>
            messages.push(message)
            if (message.type === 'start') {
                this.emitMessage({ type: 'status', state: 'navigating', target: message.target })
                this.emitMessage({ type: 'downloads', networkSummary: { downloads: [{
                    id: 'file-1', fileName: 'facts.txt', textContent: 'Downloaded source text',
                }] } })
                let frame = 0
                this.frameTimer = setInterval(() => {
                    frame += 1
                    this.emitMessage({
                        type: 'frame', image: 'ZmFrZQ==', width: 640, height: 400,
                        url: frame < 4 ? 'https://example.com/start' : 'https://example.com/final',
                        title: 'Rendered title', capturedAt: new Date().toISOString(),
                        evidence: { textExcerpt: 'Rendered text from the live browser.' },
                    })
                }, 150)
            }
            if (message.type === 'end' && this.frameTimer) clearInterval(this.frameTimer)
        }

        close() {
            if (this.frameTimer) clearInterval(this.frameTimer)
            this.readyState = WebSocket.CLOSED
            setTimeout(() => this.emit('close'), 0)
        }

        private emitMessage(value: Record<string, unknown>) {
            this.emit('message', Buffer.from(JSON.stringify(value)))
        }
    }

    try {
        const result = await realBrowserTaskRunner.runIsolatedBrowserTask({
            url: new URL('https://example.com/start'),
            actorId: 'verified-session-user',
            clientId: 'browser-client-id',
            chatId: 'b27905c6-9ace-47ca-a13d-4a0c738d18a7',
            cookie: 'access_token=verified-cookie-token; id=verified-session-user',
            timeoutMs: 5000,
            emit: (name, data) => emitted.push({ name, data }),
            socketFactory: (address, options) => {
                socketAddress = address
                socketOptions = options
                return new FakeBrowserSocket() as unknown as WebSocket
            },
        })

        expect(socketAddress).toMatch(/^ws:\/\/browser-api\.internal\/ws\/browser\/regular-[0-9a-f-]{36}$/)
        expect(socketOptions?.headers).toMatchObject({
            authorization: 'Bearer verified-cookie-token',
            id: 'verified-session-user',
        })
        expect(messages.find(message => message.type === 'start')).toMatchObject({
            target: 'https://example.com/start', network: 'regular',
            clientId: 'browser-client-id', chatId: 'b27905c6-9ace-47ca-a13d-4a0c738d18a7',
        })
        expect(messages.at(-1)?.type).toBe('end')
        expect(emitted.some(event => event.data.stage === 'navigating')).toBe(true)
        expect(emitted.filter(event => event.name === 'snapshot').length).toBeGreaterThan(1)
        expect(result.url).toBe('https://example.com/final')
        expect(result.title).toBe('Rendered title')
        expect(result.textExcerpt).toBe('Rendered text from the live browser.')
        expect(result.screenshot?.image).toBe('ZmFrZQ==')
        expect(result.downloadedFiles).toEqual([{ fileName: 'facts.txt', textContent: 'Downloaded source text' }])
    } finally {
        if (previousBrowserApi === undefined) delete process.env.HANASAND_BROWSER_API_INTERNAL_URL
        else process.env.HANASAND_BROWSER_API_INTERNAL_URL = previousBrowserApi
    }
})

test('browser task streams real browser navigation and visual frame progress', async () => {
    const events: string[] = []
    const reply = {
        header() { return this },
        hijack() {},
        raw: {
            destroyed: false,
            getHeaders() { return {} },
            writeHead() {},
            write(value: string) { events.push(value) },
            end() {},
        },
    }
    await browserTaskTool({
        body: {
            url: 'https://example.com/', timeoutMs: 5000,
            conversationId: 'b27905c6-9ace-47ca-a13d-4a0c738d18a7',
            browserClientId: '9ace4798-6ca1-4e3a-9341-3dd2db908733',
        },
        headers: { accept: 'text/event-stream' },
    } as never, reply as never)
    const stream = events.join('')
    expect(stream).toContain('event: progress')
    expect(stream).toContain('"stage":"navigating"')
    expect(stream).toContain('event: snapshot')
    expect(stream).toContain('"title":"Rendered page"')
    expect(stream).toContain('"encoding":"jpeg"')
    expect(stream).toContain('Rendered text')
    expect(stream).toContain('event: complete')
    expect(stream.slice(stream.lastIndexOf('event: complete'))).toContain('"screenshotAvailable":true')
    expect(stream.slice(stream.lastIndexOf('event: complete'))).not.toContain('ZmFrZQ==')
})

async function runTool(
    body: Record<string, unknown>,
    headers: Record<string, string> = {},
    tool = browserTaskTool
) {
    let statusCode: number | undefined
    let responseBody: unknown
    const reply = {
        header() { return this },
        status(code: number) {
            statusCode = code
            return this
        },
        send(value: unknown) {
            responseBody = value
            return value
        },
    }

    await tool({
        body: {
            conversationId: 'b27905c6-9ace-47ca-a13d-4a0c738d18a7',
            browserClientId: '9ace4798-6ca1-4e3a-9341-3dd2db908733',
            ...body,
        },
        headers,
    } as never, reply as never)
    return { statusCode, body: responseBody }
}
