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
