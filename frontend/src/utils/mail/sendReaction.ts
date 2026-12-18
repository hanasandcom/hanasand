import { authHeaders, fetchWithTimeout, mailApiUrl } from './client.transport'

const uncertain = 'Delivery is uncertain. Check Sent before taking any further action.'

export async function submitReaction(mailboxUser: string, id: string, emoji: string) {
    const headers = authHeaders()
    if (!headers) throw new Error('Sign in to send reactions.')
    const post = (key: string) => fetchWithTimeout(mailApiUrl('/mail/message/' + encodeURIComponent(id) + '/reactions'), {
        method: 'POST', headers: { ...headers, 'Idempotency-Key': key }, body: JSON.stringify({ mailboxUser, emoji }),
    }, 30000)
    const bytes = new TextEncoder().encode(JSON.stringify([headers.id, mailboxUser, id, emoji]))
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    const slot = 'mail-reaction:' + Array.from(hash, byte => byte.toString(16).padStart(2, '0')).join('')
    return deliverReaction(localStorage, slot, post)
}

export async function deliverReaction(store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, slot: string,
    post: (key: string) => Promise<Response>) {
    const previous = store.getItem(slot)
    if (previous === 'unknown') throw new Error(uncertain)
    const key = previous || crypto.randomUUID()
    store.setItem(slot, key)
    const response = await post(key)
    const body = await response.json().catch(() => null)
    if (body?.code === 'MAIL_SEND_OUTCOME_UNKNOWN' || body?.retryable === false && response.status === 502) {
        store.setItem(slot, 'unknown')
        throw new Error(uncertain)
    }
    if (!response.ok || body?.ok !== true || body?.sent !== true) {
        throw new Error(body?.error || 'Reaction delivery could not be confirmed.')
    }
    store.removeItem(slot)
    return body
}
