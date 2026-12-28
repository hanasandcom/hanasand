import { expect, test } from 'bun:test'
import { findRecoverableStaleTurn } from '../src/components/ai/workbench/staleTurnRecovery'

const oldTime = new Date(Date.now() - 5 * 60 * 1000).toISOString()
const oldTurn = (): AIConversation => ({
    id: 'conversation-1',
    title: 'Old question',
    createdAt: oldTime,
    updatedAt: oldTime,
    messages: [
        { id: 'user-1', role: 'user', content: 'Who am I?', createdAt: oldTime },
        { id: 'assistant-1', role: 'assistant', content: '', pending: true, createdAt: oldTime },
    ],
})

test('recovers only a stale empty assistant placeholder after its user prompt', () => {
    const turn = findRecoverableStaleTurn(oldTurn())
    expect(turn?.userMessage.content).toBe('Who am I?')
    expect(turn?.assistantMessage.id).toBe('assistant-1')
    expect(turn?.requestId).toBe('resume-assistant-1')
})

test('does not regenerate a recent, completed, ambiguous, or image-dependent turn', () => {
    const completed = oldTurn()
    completed.messages[1] = { ...completed.messages[1], pending: false, content: 'Done' }
    const partial = oldTurn()
    partial.messages[1] = { ...partial.messages[1], content: 'Partial answer' }
    const ambiguous = oldTurn()
    ambiguous.messages.splice(1, 0, { id: 'tool-1', role: 'tool', content: 'Ran a tool', createdAt: oldTime })
    const image = oldTurn()
    image.messages[0] = { ...image.messages[0], metadata: { files: [{ name: 'photo.png' }] } }
    expect(findRecoverableStaleTurn(oldTurn(), Date.now(), 10 * 60 * 1000)).toBeNull()
    expect(findRecoverableStaleTurn(completed)).toBeNull()
    expect(findRecoverableStaleTurn(partial)).toBeNull()
    expect(findRecoverableStaleTurn(ambiguous)).toBeNull()
    expect(findRecoverableStaleTurn(image)).toBeNull()
    expect(findRecoverableStaleTurn(null)).toBeNull()
})

test('ten seconds of silence permits one recovery and never replays tools', () => {
    const conversation = oldTurn()
    const reply = conversation.messages[1]
    const created = Date.parse(reply.createdAt)
    expect(findRecoverableStaleTurn(conversation, created + 9999)).toBeNull()
    expect(findRecoverableStaleTurn(conversation, created + 10000)?.assistantMessage.id).toBe(reply.id)
    for (const metadata of [{ retryId: 'once' }, { stopped: true }, { toolActivities: [{ state: 'running' }] }]) {
        reply.metadata = metadata
        expect(findRecoverableStaleTurn(conversation, created + 120000)).toBeNull()
    }
})

test('confirmed lost turns recover from the old timeout message and partial output', () => {
    const conversation = oldTurn()
    const reply = conversation.messages[1]
    reply.pending = false
    reply.error = true
    reply.content = 'No update received for two minutes. Check the result before retrying.'
    expect(findRecoverableStaleTurn(conversation, Date.now(), 10000, true)?.requestId).toBe('resume-assistant-1')
    reply.pending = true
    reply.content = 'Incomplete'
    expect(findRecoverableStaleTurn(conversation)).toBeNull()
    expect(findRecoverableStaleTurn(conversation, Date.now(), 10000, true)?.userMessage.id).toBe('user-1')
    reply.metadata = { stopped: true }
    expect(findRecoverableStaleTurn(conversation, Date.now(), 10000, true)).toBeNull()
})

test('a missing connection never replays a delegated prompt as a new solo turn', () => {
    const conversation = oldTurn()
    conversation.messages[1].metadata = {toolActivities: [{id:'agent-1-start-123', state:'running', reply:'Chapter one'}]}
    expect(findRecoverableStaleTurn(conversation, Date.now(), 10000, true)).toBeNull()
})

test('only the sender can recover a shared turn, and interleaved senders never pair', () => {
    const chat = oldTurn()
    chat.isGroup = true
    for (const message of chat.messages) message.authorId = 'member'
    const recover = (id: string) => findRecoverableStaleTurn(chat, Date.now(), 10000, true, id)
    expect(recover('member')).toBeTruthy()
    expect(recover('owner')).toBeNull()
    chat.messages[0].authorId = 'owner'
    expect(recover('member')).toBeNull()
    expect(recover('owner')).toBeNull()
})
