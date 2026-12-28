import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToolMessage } from '../src/components/ai/chat/chatMessages'
import { withoutTransientBrowserFrame } from '../src/components/ai/workbench/assistantToolMessages'
import { browserProgressMessage } from '../src/components/ai/workbench/browserProgressMessage'

test('live browser image frames stay in UI state and are excluded from persisted chat messages', () => {
    const message = {
        id: 'tool-browser',
        role: 'tool' as const,
        content: 'Browsing example.com…',
        createdAt: '2026-12-12T12:00:00.000Z',
        metadata: {
            tool: 'browser_task',
            browserTitle: 'Example',
            browserFrame: { encoding: 'jpeg', image: 'ZmFrZQ==', width: 640, height: 400 },
        },
    }

    const persisted = withoutTransientBrowserFrame(message)
    expect(message.metadata.browserFrame.image).toBe('ZmFrZQ==')
    expect(persisted.metadata).not.toHaveProperty('browserFrame')
    expect(persisted.metadata.browserTitle).toBe('Example')
})

test('browser card renders the live runner JPEG frame inline', () => {
    const html = renderToStaticMarkup(<ToolMessage
        message={{
            id: 'browser-frame', role: 'tool', content: 'Browsing example.com…', createdAt: '2026-12-12T12:00:00Z',
            metadata: {
                tool: 'browser_task', toolState: 'running', browserUrl: 'https://example.com/',
                browserActivity: 'Page preview after scrolling example.com',
                browserFrame: { encoding: 'jpeg', image: 'ZmFrZQ==', width: 640, height: 400 },
            },
        }}
        artifacts={[]}
    />)
    expect(html).toContain('src="data:image/jpeg;base64,ZmFrZQ=="')
    expect(html).toContain('Live browser page preview')
    expect(html).toContain('aria-label="Browsing example.com"')
    expect(html).toContain('Page preview after scrolling example.com')
})

test('browser research cards show first-interactive and five-site batch timings', () => {
    const html = renderToStaticMarkup(<ToolMessage message={{
        id: 'browser-timed', role: 'tool', content: 'Tool browser_task executed for URL: https://example.com/',
        createdAt: '2026-12-12T12:00:00Z', metadata: {
            tool: 'browser_task', toolState: 'completed', browserUrl: 'https://example.com/',
            browserTitle: 'Example', browserFirstInteractiveMs: 1840, toolDurationMs: 4200, browserBatchDurationMs: 6100,
        },
    }} artifacts={[]} />)
    expect(html).toContain('Interactive 1.8s')
    expect(html).toContain('Page 4.2s')
    expect(html).toContain('Batch 6.1s')
})

test('first browser frame records the page interactive delay once', () => {
    const startedAt = Date.now() - 90
    const update = browserProgressMessage({ id: 'tool', role: 'tool', content: 'Browsing example.com…', createdAt: '', metadata: {} }, {
        url: 'https://example.com/', screenshot: { encoding: 'jpeg', image: 'ZmFrZQ==', width: 640, height: 400 },
    }, startedAt)
    expect(update.firstInteractiveMs).toBeGreaterThanOrEqual(90)
    expect(update.message.metadata?.browserFirstInteractiveMs).toBe(update.firstInteractiveMs)
    expect(update.message.metadata?.browserUrl).toBe('https://example.com/')
})

test('concurrent browser tasks render separate live page frames and site labels', () => {
    const cards = [
        { id: 'browser-one', url: 'https://example.com/', host: 'example.com', image: 'ZmFrZTE=' },
        { id: 'browser-two', url: 'https://example.org/', host: 'example.org', image: 'ZmFrZTI=' },
    ].map((item) => <ToolMessage
        key={item.id}
        message={{
            id: item.id, role: 'tool', content: `Browsing ${item.host}…`, createdAt: '2026-12-12T12:00:00Z',
            metadata: {
                tool: 'browser_task', toolState: 'running', browserUrl: item.url,
                browserActivity: `Viewing ${item.host}`, browserFrame: {
                    encoding: 'jpeg', image: item.image, width: 640, height: 400,
                },
            },
        }}
        artifacts={[]}
    />)
    const html = renderToStaticMarkup(<>{cards}</>)

    expect(html).toContain('src="data:image/jpeg;base64,ZmFrZTE="')
    expect(html).toContain('src="data:image/jpeg;base64,ZmFrZTI="')
    expect(html).toContain('aria-label="Browsing example.com"')
    expect(html).toContain('aria-label="Browsing example.org"')
})
