import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { authHeaders, request, postJson } from './client.transport'

type Reminder = { id: string, messageId: string, subject: string, sender: string, createdAt: string }
type Reactions = { counts: Record<string, number>, mine: string[] }
const message = (id: string) => '/mail/message/' + encodeURIComponent(id)
function read<T>(path: string, method = 'GET') {
    const headers = authHeaders()
    if (!headers) throw new Error('Sign in to open mail.')
    return request<T>(path, { method, headers })
}

export const readerApi = {
    reminders: (user: string) => read<{ reminders: Reminder[] }>('/mail/reminders?mailboxUser=' + encodeURIComponent(user)),
    remind: (mailboxUser: string, messageId: string) => postJson('/mail/reminders', { mailboxUser, messageId }),
    complete: (id: string) => read('/mail/reminders/' + encodeURIComponent(id), 'DELETE'),
    reactions: (user: string, id: string) => read<Reactions>(message(id) + '/reactions?mailboxUser=' + encodeURIComponent(user)),
    react: (mailboxUser: string, id: string, emoji: string, active: boolean) =>
        postJson(message(id) + '/reactions', { mailboxUser, emoji, active }),
    translate: (mailboxUser: string, id: string, language: string) =>
        backendJsonRequest<{ translated: string }>(message(id) + '/translate', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mailboxUser, language }),
            errorMessage: 'Translation failed.',
        }),
}
