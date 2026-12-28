import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { agentHistory, Followup } from '../src/components/ai/chat/agentFollowup'
import { encodeSpeech } from '../src/components/ai/chat/VoiceInput'
import { previousAttachmentRecords } from '../src/components/ai/workbench/previousAttachments'

test('follow-ups retain only the selected agent and original turn', () => {
    const agent = { number: 3, label: 'Say hi', tools: [], reply: 'Hi' }
    const messages = [['a', 3], ['a', 1], ['b', 3]].map((key, i) => ({
        id: String(i), role: 'user' as const, content: 'Next ' + i, createdAt: '', metadata: { agentThread: JSON.stringify(key) },
    }))
    const context = agentHistory(agent, 'a', messages)
    expect(context.history.map(m => m.content)).toEqual(['Say hi', 'Hi', 'Next 0'])
    const html = renderToStaticMarkup(<Followup context={context} send={async () => {}} busy={false} number={3} />)
    for (const label of ['Message Agent 3', 'Dictate message', 'type="file" multiple=""', 'Send follow-up']) expect(html).toContain(label)
})

test('agent follow-ups retain parent attachment references in their own thread after refresh', () => {
    const parentFiles = [{ id: 'parent-pdf', name: 'field-report.pdf', type: 'application/pdf', size: 24 }]
    const parent = 'parent-assistant'
    const messages: AIConversationMessage[] = [
        { id: 'parent-user', role: 'user', content: 'Read the report', createdAt: '', metadata: { files: parentFiles } },
        { id: 'request', role: 'user', content: 'Delegate field-report.pdf', createdAt: '' },
        { id: parent, role: 'assistant', content: 'Two agents finished.', createdAt: '' },
        { id: 'other-agent', role: 'user', content: 'Private file', createdAt: '',
            metadata: { agentThread: JSON.stringify([parent, 2]), files: [{ id: 'other-pdf', name: 'other.pdf' }] } },
    ]
    const context = agentHistory({ number: 1, label: 'Read page 1', reply: 'Done', tools: [] }, parent, messages)
    expect(previousAttachmentRecords(context.history, context.thread)).toEqual(parentFiles)
})

test('dictation encodes signed 16-bit little endian audio', () => {
    expect([...atob(encodeSpeech(new Float32Array([0, 1, -1])))].map(c => c.charCodeAt(0))).toEqual([0, 0, 255, 127, 1, 128])
})
