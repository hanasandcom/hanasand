import { expect, test } from 'bun:test'
import { sendReactionOnce } from '../packages/hanasand/src/mail/components/sendReactionOnce'

test('one reaction request across duplicate clicks and opening a previously reacted message', async () => {
    const sent = new Set<string>()
    const initial = { counts: { '👍': 2 }, mine: [] }
    let requests = 0
    const submit = () => sendReactionOnce(sent, initial, '👍', async () => ++requests)
    const [updated, duplicate] = await Promise.all([submit(), submit()])
    expect(duplicate).toBeUndefined()
    expect(updated).toEqual({ counts: { '👍': 3 }, mine: ['👍'] })
    await submit()
    await sendReactionOnce(new Set(), updated!, '👍', async () => ++requests)
    expect(requests).toBe(1)
})

test('errors propagate and a failed reaction can be retried explicitly', async () => {
    const sent = new Set<string>()
    const initial = { counts: {}, mine: [] }
    await expect(sendReactionOnce(sent, initial, '🙏', async () => { throw Error('Denied') })).rejects.toThrow('Denied')
    expect((await sendReactionOnce(sent, initial, '🙏', async () => true))?.mine).toEqual(['🙏'])
})

import { deliverReaction } from '../src/utils/mail/sendReaction'

function storage() {
    const map = new Map<string, string>()
    return {
        getItem: (key: string) => map.get(key) || null,
        setItem: (key: string, value: string) => { map.set(key, value) },
        removeItem: (key: string) => { map.delete(key) },
    }
}

test('reuses a persisted UUID after lost response and accepts a replay', async () => {
    const store = storage()
    const keys: string[] = []
    await expect(deliverReaction(store, 'a', async key => { keys.push(key); throw Error('Offline') })).rejects.toThrow('Offline')
    await deliverReaction(store, 'a', async key => {
        keys.push(key)
        return Response.json({ ok: true, sent: true, messageId: 'reply' })
    })
    expect(keys[0]).toMatch(/^[a-f0-9-]{36}$/)
    expect(keys[0]).toBe(keys[1])
    expect(store.getItem('a')).toBeNull()
})

test('does not resend after an uncertain SMTP result even after reopening', async () => {
    const store = storage()
    let attempts = 0
    const post = async () => {
        attempts++
        return Response.json({ code: 'MAIL_SEND_OUTCOME_UNKNOWN', retryable: false }, { status: 502 })
    }
    for (let i = 0; i < 2; i++) await expect(deliverReaction(store, 'a', post)).rejects.toThrow('Delivery is uncertain')
    expect(attempts).toBe(1)
})
