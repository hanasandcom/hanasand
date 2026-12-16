import { NextRequest, NextResponse } from 'next/server'
import { clientHeaders } from '@/utils/auth/clientHeaders'
import { identityApiUrl } from '@/utils/auth/authApiUrl'
import { requestHostname } from '@/utils/proxy/authResponses'
import { setAuthCookies } from '@/app/api/auth/_authCookies'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
    const host = requestHostname(request)
    if (process.env.NODE_ENV !== 'development' || !['localhost', '127.0.0.1', '::1'].includes(host)) {
        return NextResponse.json({ error: 'Local Identity sign-in is only available in development.' }, { status: 404 })
    }
    if (!isLocalSameOriginRequest(request)) {
        return NextResponse.json({ error: 'The sign-in request origin is invalid.' }, { status: 403 })
    }

    const body = await request.json().catch(() => null) as {
        code?: unknown
        verifier?: unknown
        publicJwk?: unknown
    } | null
    if (
        typeof body?.code !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(body.code) ||
        typeof body.verifier !== 'string' || !/^[A-Za-z0-9_-]{43,128}$/.test(body.verifier) ||
        !isDevicePublicJwk(body.publicJwk)
    ) {
        return NextResponse.json({ error: 'The Identity sign-in code is invalid or expired.' }, { status: 400 })
    }

    const upstream = await fetch(`${identityApiUrl(request).replace(/\/$/, '')}/auth/sso/mobile/exchange`, {
        method: 'POST',
        headers: {
            ...clientHeaders(request),
            'Content-Type': 'application/json',
            'x-device-public-jwk': JSON.stringify(body.publicJwk),
        },
        body: JSON.stringify({ code: body.code, verifier: body.verifier }),
        cache: 'no-store',
        redirect: 'error',
    }).catch(() => null)

    if (!upstream) {
        return NextResponse.json({ error: 'Identity is temporarily unavailable. Please try again.' }, { status: 502 })
    }
    const result = await upstream.json().catch(() => null)
    if (!upstream.ok || typeof result?.id !== 'string' || typeof result?.token !== 'string') {
        return NextResponse.json(
            { error: result?.error || 'The Identity sign-in code is invalid or expired.' },
            { status: upstream.status || 502 },
        )
    }

    const response = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } })
    setAuthCookies(request, response, result)
    return response
}

function isLocalSameOriginRequest(request: NextRequest) {
    const origin = request.headers.get('origin')
    if (!origin) return false
    try {
        const parsedOrigin = new URL(origin)
        const host = (request.headers.get('x-forwarded-host') || request.headers.get('host') || request.nextUrl.host)
            .split(',')[0]
            .trim()
        const protocol = (request.headers.get('x-forwarded-proto') || request.nextUrl.protocol)
            .split(',')[0]
            .trim()
        const requestOrigin = new URL(`${protocol.replace(/:?$/, ':')}//${host}`).origin
        return parsedOrigin.origin === requestOrigin && ['localhost', '127.0.0.1', '::1'].includes(parsedOrigin.hostname)
    } catch {
        return false
    }
}

function isDevicePublicJwk(value: unknown): value is { kty: 'EC', crv: 'P-256', x: string, y: string } {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false
    const jwk = value as Record<string, unknown>
    return jwk.kty === 'EC' && jwk.crv === 'P-256' &&
        typeof jwk.x === 'string' && /^[A-Za-z0-9_-]{43}$/.test(jwk.x) &&
        typeof jwk.y === 'string' && /^[A-Za-z0-9_-]{43}$/.test(jwk.y)
}
