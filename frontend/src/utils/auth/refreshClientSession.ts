'use client'

import { getCookie, setSharedCookieWithExpiresAt } from '@/utils/cookies/cookies'
import { createDeviceProof } from '@/utils/auth/deviceProof'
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
        const url = `${identityApiBase}/auth/token/${encodeURIComponent(id)}`
        const proof = await createDeviceProof(token, 'GET', url)
        const response = await fetch(
            url,
            {
                headers: {
                    Authorization: `Bearer ${token}`,
                    DPoP: proof.proof,
                    'x-device-proof-method': 'GET',
                    'x-device-proof-url': url,
                },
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
        if (getCookie('access_token') !== token || getCookie('id') !== id) return 'unavailable'
        if (expiresAt) setSharedCookieWithExpiresAt('id', id, expiresAt)
        setSharedCookieWithExpiresAt('access_token', session.token, expiresAt)
        if (expiresAt) {
            setSharedCookieWithExpiresAt('session_expires_at', expiresAt, expiresAt)
        }
        setSharedCookieWithExpiresAt('auth_checked_at', new Date().toISOString(), expiresAt)
        return 'refreshed'
    } catch {
        return 'unavailable'
    } finally {
        window.clearTimeout(timeout)
    }
}
