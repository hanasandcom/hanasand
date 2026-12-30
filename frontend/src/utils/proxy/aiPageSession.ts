import { NextRequest, NextResponse } from 'next/server'
import tokenIsValid, { type TokenValidationResult } from './tokenIsValid'
import { clearAuthCookies } from '@/app/api/auth/_authCookies'
import { authCookieOptions } from './authResponses'
import { identityApiUrl } from '@/utils/auth/authApiUrl'

type AiPageSession = {
    requiresAuth: boolean
    response?: NextResponse
    validation?: TokenValidationResult
}

export async function prepareAiPageSession(
    request: NextRequest,
    path: string,
    headers: Headers,
): Promise<AiPageSession> {
    const entryPath = path === '/ai' || path === '/ai/window'
    const conversationId = entryPath ? undefined : path.match(/^\/ai\/([^/]+)$/)?.[1]
    const guestDraftId = request.cookies.get('ai_guest_draft')?.value
    const isGuestConversation = Boolean(conversationId && conversationId === guestDraftId)
    const isAiPage = entryPath || Boolean(conversationId)
    const hasSession = Boolean(request.cookies.get('id') && request.cookies.get('access_token'))
    const requiresAuth = Boolean(conversationId && !isGuestConversation)
        || Boolean(entryPath && hasSession && !guestDraftId)
    let response: NextResponse | undefined

    if (isGuestConversation || (entryPath && guestDraftId)) {
        const originalCookie = headers.get('cookie')
        stripAuthCookies(headers)
        if (guestDraftId && hasSession) {
            const validation = await validateAiSession(request)
            if (validation.valid) {
                if (originalCookie) headers.set('cookie', originalCookie)
                return { requiresAuth: true, validation }
            }
            response = guestResponse(request, headers, validation.state === 'invalid')
        }
        return { requiresAuth: false, response }
    }
    if (!requiresAuth || !isAiPage || !hasSession) return { requiresAuth }

    const validation = await validateAiSession(request)

    if (entryPath && validation.state !== 'valid') {
        stripAuthCookies(headers)
        response = guestResponse(request, headers, validation.state === 'invalid')
        return { requiresAuth: false, response }
    }
    return { requiresAuth: true, validation }
}

function guestResponse(request: NextRequest, headers: Headers, expired: boolean) {
    if (expired) headers.set('x-hanasand-ai-session-expired', '1')
    const response = NextResponse.next({ request: { headers } })
    if (expired) {
        clearAuthCookies(request, response)
        response.cookies.set('ai_signin_prompt', '1', {
            path: '/', maxAge: 120, sameSite: 'lax',
            secure: authCookieOptions(request).secure,
        })
    }
    return response
}

function stripAuthCookies(headers: Headers) {
    const authCookies = new Set([
        'name', 'access_token', 'id', 'avatar', 'roles', 'session_expires_at',
        'auth_checked_at', 'impersonation_token', 'impersonating_id', 'impersonating_name',
    ])
    const remaining = (headers.get('cookie') || '').split(';').map(value => value.trim())
        .filter(value => value && !authCookies.has(value.split('=', 1)[0]))
    if (remaining.length) headers.set('cookie', remaining.join('; '))
    else headers.delete('cookie')
}

function isExpired(request: NextRequest) {
    const expiresAt = Date.parse(request.cookies.get('session_expires_at')?.value || '')
    return Number.isFinite(expiresAt) && expiresAt <= Date.now()
}

function validateAiSession(request: NextRequest): Promise<TokenValidationResult> {
    if (isExpired(request)) return Promise.resolve({ valid: false, state: 'invalid' })
    return tokenIsValid(
        request.cookies.get('access_token')!.value,
        request.cookies.get('id')!.value,
        request.cookies.get('impersonation_token')?.value,
        {
            identityApiBase: identityApiUrl(request),
            timeoutMs: 1500,
            retries: 0,
            deviceProof: {
                proof: request.headers.get('dpop') || undefined,
                method: request.headers.get('x-device-proof-method') || request.method,
                url: request.headers.get('x-device-proof-url') || request.url,
            },
        },
    )
}
