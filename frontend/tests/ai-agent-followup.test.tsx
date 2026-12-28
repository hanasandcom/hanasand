import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { agentHistory, Followup } from '../src/components/ai/chat/agentFollowup'
import { encodeSpeech } from '../src/components/ai/chat/VoiceInput'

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

test('dictation encodes signed 16-bit little endian audio', () => {
    expect([...atob(encodeSpeech(new Float32Array([0, 1, -1])))].map(c => c.charCodeAt(0))).toEqual([0, 0, 255, 127, 1, 128])
})
