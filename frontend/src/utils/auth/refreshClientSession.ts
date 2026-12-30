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
let pending: { token: string; id: string; request: Promise<ClientSessionRefresh> } | undefined

export function refreshClientSession(): Promise<ClientSessionRefresh> {
    const token = getCookie('access_token') || ''
    const id = getCookie('id') || ''
    if (pending && pending.token === token && pending.id === id) return pending.request
    const request = validate().finally(() => { if (pending?.request === request) pending = undefined })
    pending = { token, id, request }
    return request
}

async function validate(retry = true): Promise<ClientSessionRefresh> {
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
        if (getCookie('access_token') !== token || getCookie('id') !== id) return 'unavailable'
        // Identity uses 401 for both expired tokens and rejected single-use device proofs.
        if (response.status === 401) return retry ? validate(false) : 'expired'
        if (!response.ok) return 'unavailable'

        const session = await response.json() as IdentitySessionResponse
        if (session.id !== id || typeof session.token !== 'string' || !session.token) {
            return 'unavailable'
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
