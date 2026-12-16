import { expect, test } from 'bun:test'
import { isGuestBrowserTask } from './guestBrowserTask'

const clientId = '00000000-0000-4000-8000-000000000001'
const chatId = '00000000-0000-4000-8000-000000000002'

test('allows only browser task requests with valid stable guest and chat IDs', () => {
    expect(isGuestBrowserTask(['tools', 'browser', 'task'], clientId, chatId)).toBe(true)
    expect(isGuestBrowserTask(['tools', 'browser', 'task'], null, chatId)).toBe(false)
    expect(isGuestBrowserTask(['tools', 'browser', 'task'], clientId, null)).toBe(false)
    expect(isGuestBrowserTask(['tools', 'hosts', 'list'], clientId, chatId)).toBe(false)
})
