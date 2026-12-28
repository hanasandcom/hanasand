import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProjectActivity } from '../src/components/ai/chat/ProjectActivity'

test('completed project activity shows observed setup duration', () => {
    const html = renderToStaticMarkup(<ProjectActivity message={{
        id: 'project', role: 'tool', content: 'Created Demo and started the app on port 3000.',
        createdAt: '2026-12-12T12:00:00Z', metadata: { tool: 'create_project', toolState: 'completed', projectName: 'Demo', toolDurationMs: 1420,
            projectVm: 'demo', projectStartupTiming: { consoleReadyAt: '2026-12-12T12:00:02Z', createToConsoleReadyMs: 2000,
                setupPath: 'warm', reconnectCount: 1, lastReconnectMs: 330 } },
    }} />)
    const [header, metrics] = html.split('aria-label="Project timing"')
    expect(header).toContain('Terminal')
    expect(header).not.toContain('1.4s')
    expect(metrics).toContain('Setup 1.4s')
    expect(metrics).toContain('Console 2.0s')
    expect(metrics).toContain('Warm start')
    expect(metrics).toContain('1 reconnect (330ms)')
    expect(metrics.match(/<svg/g)).toHaveLength(4)
})
