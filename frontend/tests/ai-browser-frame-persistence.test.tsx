import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { ToolMessage } from '../src/components/ai/chat/chatMessages'
import { withoutTransientBrowserFrame } from '../src/components/ai/workbench/useAssistantToolExecution'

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
            id: 'browser-frame', role: 'tool', content: 'Navigating to example.com…', createdAt: '2026-12-12T12:00:00Z',
            metadata: {
                tool: 'browser_task', toolState: 'running', browserUrl: 'https://example.com/',
                browserFrame: { encoding: 'jpeg', image: 'ZmFrZQ==', width: 640, height: 400 },
            },
        }}
        artifacts={[]}
    />)
    expect(html).toContain('src="data:image/jpeg;base64,ZmFrZQ=="')
    expect(html).toContain('Live browser page preview')
})
