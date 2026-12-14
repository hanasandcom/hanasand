import { afterEach, expect, mock, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import WebSocket from 'ws'

const realBrowserTaskRunner = await import('../../src/handlers/tools/browserTaskRunner.ts')

let policyCalls = 0
let authenticated = true

mock.module('#utils/auth/tokenWrapper.ts', () => ({
    default: async () => ({ valid: authenticated, id: authenticated ? 'browser-task-test' : undefined }),
}))
mock.module('../../src/handlers/tools/agentActionPolicy.ts', () => ({
    applyAgentActionPolicy: async () => {
        policyCalls += 1
        return null
    },
}))
const { createBrowserTaskTool } = await import('../../src/handlers/tools/browserTask.ts')
const browserTaskTool = createBrowserTaskTool(async ({ emit, actorId }) => {
    expect(actorId).toBe('browser-task-test')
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
        consoleMessages: [], pageErrors: [],
    }
})

afterEach(() => {
    authenticated = true
    policyCalls = 0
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

test('browser task rejects an unauthenticated actor before policy evaluation', async () => {
    authenticated = false
    const { statusCode, body } = await runTool({ url: 'https://example.com/' })

    expect(statusCode).toBe(401)
    expect(body).toEqual({ error: 'Unauthorized.' })
    expect(policyCalls).toBe(0)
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
        })
        expect(messages.at(-1)?.type).toBe('end')
        expect(emitted.some(event => event.data.stage === 'navigating')).toBe(true)
        expect(emitted.filter(event => event.name === 'snapshot').length).toBeGreaterThan(1)
        expect(result.url).toBe('https://example.com/final')
        expect(result.title).toBe('Rendered title')
        expect(result.textExcerpt).toBe('Rendered text from the live browser.')
        expect(result.screenshot?.image).toBe('ZmFrZQ==')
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
        body: { url: 'https://example.com/', timeoutMs: 5000 },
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

async function runTool(body: Record<string, unknown>) {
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

    await browserTaskTool({ body } as never, reply as never)
    return { statusCode, body: responseBody }
}
