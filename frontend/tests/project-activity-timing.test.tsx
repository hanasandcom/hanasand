import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProjectActivity } from '../src/components/ai/chat/ProjectActivity'

test('startup timing defaults to one total with a closed breakdown', () => {
    const html = renderToStaticMarkup(<ProjectActivity message={{
        id: 'project', role: 'tool', content: 'Created Demo and started the app on port 3000.',
        createdAt: '2026-12-12T12:00:00Z', metadata: { tool: 'create_project', toolState: 'completed', projectName: 'Demo', toolDurationMs: 1420,
            projectVm: 'demo', projectStartupTiming: { consoleReadyAt: '2026-12-12T12:00:02Z', createToConsoleReadyMs: 2000,
                setupPath: 'warm', reconnectCount: 1, lastReconnectMs: 330 } },
    }} />)
    const [header, metrics] = html.split('</summary>')
    expect(header).toContain('<details')
    expect(header).not.toMatch(/<details[^>]* open/)
    expect(header).toContain('2.0s')
    expect(header).not.toContain('reconnect')
    expect(header).toContain('Terminal')
    expect(header).not.toContain('1.4s')
    expect(metrics).toContain('Tool runtime 1.4s')
    expect(metrics).toContain('Console ready 2.0s')
    expect(metrics).toContain('Warm start')
    expect(metrics).toContain('1 reconnect (330ms)')
    expect(metrics.match(/<svg/g)).toHaveLength(4)
})

test('overlapping milestones and reconnects do not inflate the total', () => {
    const html = renderToStaticMarkup(<ProjectActivity message={{
        id: 'project', role: 'tool', content: 'Created Demo.', createdAt: '2026-12-12T12:00:00Z',
        metadata: { tool: 'create_project', toolState: 'completed', toolDurationMs: 8900,
            projectStartupTiming: { consoleReadyAt: '2026-12-12T12:00:03Z', createToConsoleReadyMs: 3600,
                reconnectCount: 1, lastReconnectMs: 773, pwdVerified: true, createToPwdMs: 4200 } },
    }} />)
    const [header, metrics] = html.split('</summary>')
    expect(header).toContain('3.6s')
    expect(header).not.toContain('8.9s')
    expect(metrics).toContain('Tool runtime 8.9s')
    expect(metrics).toContain('pwd returned 4.2s')
    expect(metrics).toContain('1 reconnect (773ms)')
})
