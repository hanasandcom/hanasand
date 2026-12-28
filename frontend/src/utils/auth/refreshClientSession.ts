'use client'

import { getCookie, setCookieWithExpiresAt } from 'hanasand/cookies'
import { publicRuntimeValue } from '@/utils/publicRuntimeConfig'

export type ClientSessionRefresh = 'refreshed' | 'expired' | 'unavailable'

type IdentitySessionResponse = {
    id?: unknown
    token?: unknown
    expires_at?: unknown
}

const identityApiBase = (publicRuntimeValue('NEXT_PUBLIC_IDENTITY_API_URL') || 'https://identity.hanasand.com/api').replace(/\/$/, '')

/** Validate the current session and persist Identity's rotated access token. */
export async function refreshClientSession(): Promise<ClientSessionRefresh> {
    const id = getCookie('id') || ''
    const token = getCookie('access_token') || ''
    if (!id || !token) return 'expired'

    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 8000)
    try {
        const response = await fetch(
            `${identityApiBase}/auth/token/${encodeURIComponent(id)}`,
            {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
                credentials: 'include',
                signal: controller.signal,
            },
        )
        if (response.status === 401 || response.status === 403) return 'expired'
        if (!response.ok) return 'unavailable'

        const session = await response.json() as IdentitySessionResponse
        if (session.id !== id || typeof session.token !== 'string' || !session.token) {
            return 'expired'
        }

        const expiresAt = typeof session.expires_at === 'string'
            ? session.expires_at
            : null
        setCookieWithExpiresAt('access_token', session.token, expiresAt)
        if (expiresAt) {
            setCookieWithExpiresAt('session_expires_at', expiresAt, expiresAt)
        }
        setCookieWithExpiresAt('auth_checked_at', new Date().toISOString(), expiresAt)
        return 'refreshed'
    } catch {
        return 'unavailable'
    } finally {
        window.clearTimeout(timeout)
    }
}
