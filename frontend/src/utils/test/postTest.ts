import config from '@/config'
import { getCookie } from 'hanasand/cookies'

type PostTestProps = {
    url: string
    timeout?: number
    stages?: Array<{ duration: string, target: number }>
}

type PostTestResult =
    | { ok: true, test: Test }
    | { ok: false, error: string, quota?: LoadTestQuota }

export const loadTestClientIdStorageKey = 'hanasand:load-testing-client-id'

export async function postTest({ url, timeout, stages }: PostTestProps): Promise<PostTestResult> {
    const controller = new AbortController()
    const fetchTimeout = setTimeout(() => controller.abort(), Math.max(config.abortTimeout, 15000))

    try {
        const id = getCookie('id')
        const headers = new Headers({ 'Content-Type': 'application/json' })
        if (id) {
            headers.set('id', id)
            const token = getCookie('access_token')
            if (token) headers.set('authorization', 'Bearer ' + token)
        } else {
            headers.set('x-load-test-client-id', getOrCreateLoadTestClientId())
        }

        const response = await fetch(`${config.url.api}/test`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ url, timeout, stages }),
            signal: controller.signal
        })

        clearTimeout(fetchTimeout)
        const data = await response.json().catch(() => null)
        if (!response.ok) {
            return {
                ok: false,
                error: data?.error || 'Failed to create test.',
                quota: data?.quota
            }
        }

        return { ok: true, test: data }
    } catch (error) {
        console.error(`Error creating test: ${error}`)
        if (controller.signal.aborted) {
            return { ok: false, error: 'The request timed out. Check recent runs before trying again.' }
        }
        return { ok: false, error: 'Please try again later.' }
    } finally {
        clearTimeout(fetchTimeout)
    }
}

export function getOrCreateLoadTestClientId() {
    try {
        const existing = window.localStorage.getItem(loadTestClientIdStorageKey)
        if (existing) {
            return existing
        }
        const next = crypto.randomUUID()
        window.localStorage.setItem(loadTestClientIdStorageKey, next)
        return next
    } catch {
        return 'browser-storage-unavailable'
    }
}
