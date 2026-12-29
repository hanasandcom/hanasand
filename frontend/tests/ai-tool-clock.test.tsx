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
