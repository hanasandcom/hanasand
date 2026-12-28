import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { BrowserPages } from '../src/components/ai/chat/browserPages'
import { BrowserApproval, BrowserControl, BrowserDownloads } from '../src/components/ai/chat/browserControls'
import { applyBrowserEvent } from '../src/components/ai/workbench/liveBrowser'
import { buildPromptSocketRequest, createPromptTurnMessages } from '../src/components/ai/workbench/promptTurnMessages'
import { browserRequest } from '../src/components/ai/workbench/browserRequest'
import { MarkdownBlock } from '../src/components/ai/chat/chatMarkdown'

const host = 'example.org'
const approval = { id: 'id', action: 'type' as const, host, text: 'a < b', label: 'Search' }
const event = { type: 'prompt_browser', conversationId: 'c', assistantMessageId: 'a', toolId: 't' }
const browser = { id: 'page', state: 'live' as const, host, approval }

test('approval identifies the exact target and typed text, cleared on pause or host mismatch', () => {
    const [page] = applyBrowserEvent([], { ...event, browser })
    const html = renderToStaticMarkup(<BrowserApproval page={page} send={() => false} />)
    for (const label of ['Allow once', 'Decline', 'Search', host, 'a &lt; b']) expect(html).toContain(label)
    const [paused] = applyBrowserEvent([page], { ...event, browser: { ...browser, paused: true } })
    expect(paused.approval).toBeUndefined()
    expect(renderToStaticMarkup(<BrowserControl page={paused} send={() => false} />)).toContain('Resume AI control')
    expect(applyBrowserEvent([], { ...event, browser: { ...browser, host: 'other.net' } })[0].approval).toBeUndefined()
})

test('download links retain safe attachments across frames and reject unknown formats', () => {
    const frame = (mimeType: string, data: string) => ({ ...event, browser: { ...browser, download: { mimeType, data, name: 'notes' } } })
    let rows = applyBrowserEvent([], frame('text/html', btoa('<script>')))
    expect(rows[0].downloads).toBeUndefined()
    rows = applyBrowserEvent(rows, frame('application/pdf', btoa('wrong')))
    expect(rows[0].downloads).toBeUndefined()
    rows = applyBrowserEvent(rows, frame('application/pdf', btoa('%PDF-1.4')))
    rows = applyBrowserEvent(rows, frame('text/plain', btoa('sample')))
    rows = applyBrowserEvent(rows, { ...event, browser })
    const html = renderToStaticMarkup(<BrowserDownloads pages={rows} />)
    expect(html).toContain('download="notes.txt"')
    expect(html).toContain('download="notes.pdf"')
    expect(html).toContain('data:application/octet-stream;base64,')
})

test('compound research preserves the complete prompt and article source links', () => {
    const prompt = 'open vg and nrk and compare their top stories'
    expect(browserRequest(prompt)).toBeNull()
    const { userMessage, assistantMessage } = createPromptTurnMessages('c', prompt, 'model', null)
    const request = buildPromptSocketRequest({ conversationId: 'c', assistantMessageId: assistantMessage.id,
        clientName: 'model', userMessage, priority: 'instant', messages: [{ role: 'user', content: prompt }] })
    expect(request.userMessage.content).toBe(prompt)
    const html = renderToStaticMarkup(<MarkdownBlock assistant content='[VG](https://www.vg.no/a) and [NRK](https://www.nrk.no/b)' />)
    expect(html).toContain('href="https://www.vg.no/a"')
    expect(html).toContain('href="https://www.nrk.no/b"')
})

test('five publishers and accessible article previews', () => {
    const request = browserRequest('open VG, NRK, Dagbladet, TV 2, and Aftenposten')
    expect(request && 'urls' in request ? request.urls : []).toHaveLength(5)
    const html = renderToStaticMarkup(<MarkdownBlock assistant content='[1](https://www.vg.no/a "Headline | Excerpt")' />)
    expect(html).toContain('role="tooltip"')
    expect(html).toContain('Excerpt')
})

test('idle live tabs collapse without hiding research or pending approvals', () => {
    const [page] = applyBrowserEvent([], { ...event, browser })
    const render = (pending: boolean, review = false) => renderToStaticMarkup(<BrowserPages pending={pending}
        conversationId='c' messageId='a' browser={{ receive: () => {}, send: () => false,
            pages: [{ ...page, timeline: ['Reading headlines'], approval: review ? approval : undefined }] }} />)
    expect(render(true)).toContain('Hide browser preview')
    expect(render(true)).toContain('Tab actions')
    expect(render(true)).not.toContain('Close tab for')
    const compact = render(false)
    expect(compact).toContain('Open tab example.org')
    expect(compact).toContain('New tab')
    expect(compact).toContain('Research history')
    expect(compact).not.toContain('Open browser preview')
    expect(render(true)).toContain('Open browser preview')
    expect(render(false, true)).toContain('Open browser preview')
})
