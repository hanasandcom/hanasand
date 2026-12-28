import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { ProjectActivity } from '../src/components/ai/chat/ProjectActivity'

test('completed project activity shows observed setup duration', () => {
    const html = renderToStaticMarkup(<ProjectActivity message={{
        id: 'project', role: 'tool', content: 'Created Demo and started the app on port 3000.',
        createdAt: '2026-12-12T12:00:00Z', metadata: { tool: 'create_project', toolState: 'completed', projectName: 'Demo', toolDurationMs: 1420 },
    }} />)
    expect(html).toContain('Ready in 1.4s')
})
