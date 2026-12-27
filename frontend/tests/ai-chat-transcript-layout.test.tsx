import { expect, test } from 'bun:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { elapsedText } from '../src/components/ai/chat/ThinkingIndicator'
import { ChatTranscript } from '../src/components/ai/chat/chatTranscript'

test('chat transcript stays within the composer content width', () => {
    const html = renderToStaticMarkup(createElement(ChatTranscript, {
        conversation: null,
        scrollRef: { current: null },
        hasReadyModel: false,
        isAuthenticated: false,
        isThinking: false,
        onEditPrompt: () => {},
        onDeletePrompt: () => {},
        onMovePrompt: () => {},
        onPreview: () => {},
    }))

    expect(html).toContain('mx-auto w-full max-w-4xl space-y-6')
})

test('elapsed time matches desktop rounding and minute and hour boundaries', () => {
    expect(elapsedText(-500)).toBe('1s')
    expect(elapsedText(59499)).toBe('59s')
    expect(elapsedText(59500)).toBe('1m 0s')
    expect(elapsedText(3599500)).toBe('1h 0m 0s')
    expect(elapsedText(7263000)).toBe('2h 1m 3s')
})

import { AgentActivity, agentTranscript } from '../src/components/ai/chat/agentActivity'

test('legacy agent replies are available only on demand', () => {
    const rows = [1,2].map(i => ({ id: `agent-${i}-end-100`, label: 'Say hi', state: 'completed' }))
    const { content, agents } = agentTranscript('Done.\n\n**Agent 1**\n\nHello\n\n**Agent 2**\n\nHi 👋', rows)
    expect(content).toBe('Done.')
    expect(agents.map(a => a.reply)).toEqual(['Hello', 'Hi 👋'])
    const html = renderToStaticMarkup(createElement(AgentActivity, { agents }))
    expect(html).toContain('aria-haspopup="dialog"')
    expect(html).not.toContain('Say hi')
    expect(html).not.toContain('Hello')
    expect(agentTranscript('Main answer', [{ ...rows[0], reply: 'Worker answer' }]).agents[0].reply).toBe('Worker answer')
})
