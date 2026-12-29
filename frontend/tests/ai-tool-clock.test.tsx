import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { ChatTranscript } from '../src/components/ai/chat/chatTranscript'

test('completed request clock shares the tool summary row outside the disclosure button', () => {
    const noop = () => {}
    const conversation = { messages: [{ id: 'a', role: 'assistant', content: 'Answer', metadata: {
        inferenceTiming: { completedMs: 150100 },
        toolActivities: [{ id: 'search', label: 'Searching the web', state: 'completed', startedAt: 1, endedAt: 1001 }],
    } }] } as unknown as AIConversation
    const html = renderToStaticMarkup(<ChatTranscript conversation={conversation} isThinking={false}
        scrollRef={{ current: null }} suggestions={[]} onSelectSuggestion={noop} onEditPrompt={noop}
        onDeletePrompt={noop} onMovePrompt={noop} onPreview={noop} />)
    expect(html).toMatch(/1 tool call[\s\S]*?<\/button><section[^>]*><button[^>]*Request timing, 150.1s/)
    expect(html.match(/Request timing,/g)).toHaveLength(1)
})

import { applyToolProgress } from '../src/components/ai/workbench/toolProgressMessages'
import { activityRows } from '../src/components/ai/chat/chatActivityResults'

test('three successful browser visits stay in history even without a separate search or failure', () => {
    let chat = { messages: [{ id: 'a', role: 'assistant', content: '', pending: true }] } as unknown as AIConversation
    for (const n of [1, 2, 3]) {
        const event = { type: 'prompt_tool', assistantMessageId: 'a', toolId: 'browser_task_' + n + '_1234' } as const
        chat = applyToolProgress(chat, { ...event, toolProgressLabel: 'Using browser', toolState: 'running' })
        expect(activityRows(chat.messages[0].metadata?.toolActivities, true).labels.length).toBe(n)
        chat = applyToolProgress(chat, { ...event, toolState: 'completed', webActivity: {
            results: [{ url: 'https://paper' + n + '.example/', title: 'Paper ' + n, excerpt: 'Lead story', read: true }],
        } })
    }
    const message = chat.messages[0]
    message.pending = false
    message.content = 'Comparison'
    const noop = () => {}
    const html = renderToStaticMarkup(<ChatTranscript conversation={chat} isThinking={false}
        scrollRef={{ current: null }} suggestions={[]} onSelectSuggestion={noop} onEditPrompt={noop}
        onDeletePrompt={noop} onMovePrompt={noop} onPreview={noop} />)
    expect(html).toContain('3 tool calls')
    expect(html.match(/Page text/g)).toHaveLength(3)
    expect(html).toContain('https://paper3.example/')
})

test('capacity errors are plain Server busy text and other failures keep their cause', () => {
    const noop = () => {}
    const render = (content: string) => renderToStaticMarkup(<ChatTranscript conversation={{ messages: [
        { id: 'answer', role: 'assistant', content, error: true },
    ] } as unknown as AIConversation} isThinking={false} scrollRef={{ current: null }} suggestions={[]} onSelectSuggestion={noop}
    onEditPrompt={noop} onDeletePrompt={noop} onMovePrompt={noop} onPreview={noop} />)
    const html = render('The model queue is full. This request did not start.')
    expect(html).toContain('Server busy')
    expect(html).not.toContain('border-ui-danger')
    expect(render('File missing')).toContain('File missing')
})
