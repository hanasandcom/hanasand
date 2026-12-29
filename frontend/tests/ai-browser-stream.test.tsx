import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { BrowserPages, viewportPoint } from '../src/components/ai/chat/browserPages'
import { applyBrowserEvent } from '../src/components/ai/workbench/liveBrowser'
import { stalledTurns } from '../src/components/ai/workbench/useStaleTurnRecovery'

const frame = { encoding: 'jpeg' as const, image: '/9j/AA==', width: 1200, height: 600 }
const browser = { id: 'one', title: 'Example Domain', host: 'example.com', frame, state: 'live' as const,
    cursor: { x: 40, y: 30, source: 'ai' as const, clicked: true }, favicon: 'data:image/png;base64,AAAA' }
const event = { type: 'prompt_browser', toolId: 't', assistantMessageId: 'a', conversationId: 'c', browser }

test('horizontal tabs with one preview display the real site icons and cursor for this turn only', () => {
    const one = applyBrowserEvent([], event)
    const pages = applyBrowserEvent(one, { ...event, browser: { ...browser, id: 'two', host: 'example.org', favicon: 'https://test' } })
    const stream = { pages, receive() {}, send: () => false }
    const html = renderToStaticMarkup(<BrowserPages pending browser={stream} conversationId='c' messageId='a' />)
    expect(html.match(/Open browser preview/g)).toHaveLength(1)
    expect(html).toContain('Browser tabs')
    expect(html).toContain('example.org')
    expect(html.match(/aria-pressed=/g)).toHaveLength(2)
    expect(html).toContain('data:image/png;base64,AAAA')
    expect(html).not.toContain('https://test')
    expect(html).toContain('AI pointer')
    expect(html).toContain('radial-gradient')
    for (const token of ['start', 'end', 'edge', 'glow']) expect(html).toContain('var(--pointer-' + token + ')')
    expect(html).toContain('left:3.333')
    expect(html).toContain('top:5%')
    const gradients = Array.from(html.matchAll(/<linearGradient id="([^"]+)"/g), match => match[1])
    expect(new Set(gradients).size).toBe(1)
    for (const id of gradients) expect(html).toContain('fill="url(#' + id + ')"')
    expect(html).not.toContain('role="application"')
    expect(renderToStaticMarkup(<BrowserPages pending browser={stream} conversationId='other' messageId='a' />)).toBe('')
    expect(applyBrowserEvent(pages, { ...event, browser: { ...browser, state: 'closed', frame: undefined } })[0]?.live).toBe(false)
    expect(applyBrowserEvent(pages, { ...event, browser: { ...browser, frame: { ...frame, width: 0 } } })).toBe(pages)
    expect(viewportPoint(frame, { left: 10, top: 10, width: 600, height: 300 } as DOMRect, 310, 160)).toEqual({ x: 600, y: 300 })
})

test('a live browser frame keeps its own turn alive while disconnected stale requests stop spinning', () => {
    const now = Date.now()
    const messages = ['a', 'b'].map(id => ({ id, role: 'assistant', pending: true, content: '', createdAt: new Date(now - 130000).toISOString() }))
    const conversation = { id: 'c', messages } as AIConversation
    expect([...stalledTurns(conversation, applyBrowserEvent([], event, now), now)]).toEqual(['b'])
})

import { addressTarget } from '../src/components/ai/chat/browserToolbar'
test('address bar handles public hostnames and rejects credentials and scripts', () => {
    expect(addressTarget('vg.no')).toBe('https://vg.no/')
    expect(addressTarget('https://example.org/path?q=1')).toBe('https://example.org/path?q=1')
    expect(addressTarget('javascript:alert(1)')).toBeUndefined()
    expect(addressTarget('https://name:password@example.org')).toBeUndefined()
    const pages = applyBrowserEvent([], event)
    const html = renderToStaticMarkup(<BrowserPages pending browser={{ pages, receive() {}, send: () => true }} conversationId='c' messageId='a' />)
    for (const label of ['New tab', 'Fullscreen', 'Address', 'Back', 'Forward', 'Reload']) expect(html).toContain('aria-label="' + label + '"')
})

import { reorder } from '../src/components/ai/chat/browserTabActions'
test('drag moves only the dragged tab and ignores foreign drops', () => {
    const keys = ['a','b','c']
    expect(reorder(keys,'a','c')).toEqual(['b','c','a'])
    expect(reorder(keys,'c','a')).toEqual(['c','a','b'])
    expect(reorder(keys,'missing','b')).toBe(keys)
})

test('research shows activity on background tabs without another preview', () => {
    const pages = applyBrowserEvent(applyBrowserEvent([], event), { ...event,
        browser: { ...browser, id: 'two', host: 'example.org', activity: 'Reading second story' } })
    const html = renderToStaticMarkup(<BrowserPages pending browser={{ pages, receive() {}, send: () => false }}
        conversationId='c' messageId='a' />)
    expect(html).toContain('Reading second story')
    expect(html.match(/Open browser preview/g)).toHaveLength(1)
})

test('a follow-up adds a tab to one chat preview and preserves the original input routes', () => {
    let pages = applyBrowserEvent([], event)
    pages = applyBrowserEvent(pages, { ...event, assistantMessageId: 'b', browser: { ...browser, id: 'two', host: 'second.org' } })
    pages = applyBrowserEvent(pages, { ...event, conversationId: 'other', browser: { ...browser, id: 'three', host: 'other.org' } })
    const stream = { pages, receive() {}, send: () => false }
    const render = (id: string) => renderToStaticMarkup(<BrowserPages pending browser={stream} conversationId='c' messageId={id} />)
    expect(render('a')).toBe('')
    const html = render('b')
    expect(html.match(/Open browser preview/g)).toHaveLength(1)
    expect(html.match(/aria-pressed=/g)).toHaveLength(2)
    expect(html).not.toContain('other.org')
    expect(pages.map(page => page.assistantMessageId)).toEqual(['a', 'b', 'a'])
})

test('finished restorable tabs retain each site favicon and accessible tab target', () => {
    let pages = applyBrowserEvent([], event)
    pages = applyBrowserEvent(pages, { ...event, browser: { ...browser, id: 'two', host: 'second.org' } })
    for (const page of pages) pages = applyBrowserEvent(pages, { ...event, browser: {
        id: page.browserId, host: page.host, state: 'closed', restore: 'saved',
    } })
    const html = renderToStaticMarkup(<BrowserPages pending={false} browser={{ pages, receive() {}, send: () => true }}
        conversationId='c' messageId='a' />)
    expect(html).toContain('Open tab example.com')
    expect(html).toContain('Open tab second.org')
    expect(html.match(/src="data:image\/png;base64,AAAA"/g)).toHaveLength(2)
    expect(html).not.toContain('Reopen ')
    expect(html).not.toContain('New tab')
})
