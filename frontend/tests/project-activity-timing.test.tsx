import { ChatTranscript } from '../src/components/ai/chat/chatTranscript'
import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProjectActivity } from '../src/components/ai/chat/ProjectActivity'
import { InferenceTimingDetails } from '../src/components/ai/chat/InferenceTimingDetails'

const start = Date.parse('2026-12-12T12:00:00Z')
const timing = { requestedAt: start, completedMs: 1300 }
const project: AIConversationMessage = {
    id: 'project', role: 'tool', content: 'Created Demo.', createdAt: new Date(start + 10250).toISOString(),
    metadata: { tool: 'create_project', toolState: 'completed', projectName: 'Demo', toolDurationMs: 8900,
        projectVm: 'demo', openTerminal: true, projectStartupTiming: { createToConsoleReadyMs: 3600,
            setupPath: 'warm', reconnectCount: 1, lastReconnectMs: 773, pwdVerified: true, createToPwdMs: 4200 } },
}

test('one request dropdown includes setup without adding overlapping milestones', () => {
    const card = renderToStaticMarkup(<ProjectActivity message={project} />)
    expect(card).toContain('Terminal')
    expect(card).not.toContain('<details')
    expect(card).not.toContain('8.9s')
    const html = renderToStaticMarkup(<InferenceTimingDetails timing={timing} project={project} />)
    const [header, metrics] = html.split('</button>')
    expect(header.toLowerCase()).toContain('popovertarget')
    expect(metrics).toContain('popover="auto"')
    expect(header).toContain('10.3s')
    expect(header).not.toContain('1.3s')
    for (const value of ['1.3s', '2.9s', '6.1s', 'at 3.6s', 'at 4.2s', 'warm', 'Reconnect', '773ms']) expect(metrics).toContain(value)
})

test('no completed response clock while setup is in progress', () => {
    const running = { ...project, metadata: { ...project.metadata, toolState: 'running' } }
    expect(renderToStaticMarkup(<InferenceTimingDetails timing={timing} project={running} />)).toBe('')
    expect(renderToStaticMarkup(<InferenceTimingDetails timing={timing} />)).toContain('1.3s')
})

test('stored completion survives reloading a tool with its original creation date', () => {
    const saved = { ...project, createdAt: new Date(start).toISOString(),
        metadata: { ...project.metadata, projectCompletedAt: start + 11000 } }
    expect(renderToStaticMarkup(<InferenceTimingDetails timing={timing} project={saved} />)).toContain('11.0s')
})

test('project appears once inside the assistant reply before actions', () => {
    const conversation = { messages: [
        { id: 'reply', role: 'assistant', content: 'Starting project setup.', createdAt: project.createdAt,
            metadata: { inferenceTiming: timing } }, project,
    ] } as AIConversation
    const noop = () => {}
    const html = renderToStaticMarkup(<ChatTranscript conversation={conversation} scrollRef={{ current: null }}
        isThinking={false} suggestions={[]} onSelectSuggestion={noop} onEditPrompt={noop}
        onDeletePrompt={noop} onMovePrompt={noop} onPreview={noop} />)
    expect(html.match(/<article /g)).toHaveLength(1)
    expect(html.match(/>Demo</g)).toHaveLength(1)
    expect(html.indexOf('>Demo<')).toBeLessThan(html.indexOf('Copy response'))
    expect(html.match(/popover="auto"/g)).toHaveLength(1)
})

test('legacy tool creation timestamp cannot erase the response duration', () => {
    const saved = { ...project, createdAt: new Date(start + timing.completedMs).toISOString() }
    const html = renderToStaticMarkup(<InferenceTimingDetails timing={timing} project={saved} />)
    const [button, panel] = html.split('</button>')
    expect(button).toContain('10.2s')
    expect(panel).toContain('10.2s')
    expect(panel).toContain('1.3s')
    expect(panel).toContain('2.9s')
    expect(panel).toContain('6.0s')
    expect(panel).not.toContain('8.9s')
    expect(panel.indexOf('Remaining setup')).toBeLessThan(panel.indexOf('Total'))
    expect(panel.indexOf('Total')).toBeLessThan(panel.indexOf('Events'))
})

test('reconnect shows measured duration only, never a bare count', () => {
    const render = (reconnectCount: number, lastReconnectMs?: number) => renderToStaticMarkup(
        <InferenceTimingDetails timing={timing} project={{ ...project, metadata: { ...project.metadata,
            projectStartupTiming: { reconnectCount, lastReconnectMs } } }} />)
    expect(render(1, 1000)).toContain('>1s<')
    expect(render(1, 773)).not.toContain('>1<')
    expect(render(2, 1234)).toContain('Last reconnect')
    expect(render(2, 1234)).toContain('>1.234s<')
    expect(render(1)).not.toContain('Reconnect')
})

test('phase durations add up even when rounded and without a shell measurement', () => {
    for (const shell of [4249, 4251, undefined]) {
        const saved = { ...project, metadata: { ...project.metadata, projectCompletedAt: start + 10351,
            projectStartupTiming: { pwdVerified: shell !== undefined, createToPwdMs: shell } } }
        const html = renderToStaticMarkup(<InferenceTimingDetails timing={{ ...timing, completedMs: 1349 }} project={saved} />)
        const values = Array.from(html.split('</button>')[1].split('Events')[0].matchAll(/>(\d+\.\d)s</g),
            match => Math.round(Number(match[1]) * 10))
        expect(values.length).toBe(shell === undefined ? 3 : 4)
        const total = values.pop()
        expect(values.reduce((a, b) => a + b, 0)).toBe(total)
    }
})

test('only blocking work after shell verification counts toward the last six seconds', () => {
    const saved = { ...project, metadata: { ...project.metadata, projectCompletedAt: start + 10200,
        projectTrace: [['files', start + 1300], ['vm', start + 1400], ['status', start + 3000],
            ['pause', start + 5000], ['status', start + 5800], ['sync', start + 6200]] } }
    const html = renderToStaticMarkup(<InferenceTimingDetails timing={timing} project={saved} />)
    const rows = html.split('</button>')[1].split('Events')[0]
    expect(rows).not.toContain('Remaining setup')
    expect(rows).not.toContain('VM request')
    for (const label of ['VM status checks', 'Polling delay', 'Workspace sync wait']) expect(rows).toContain(label)
    expect([...rows.matchAll(/>(\d+\.\d)s</g)].map(match => match[1])).toEqual(['1.3', '2.9', '1.2', '0.8', '4.0', '10.2'])
})
