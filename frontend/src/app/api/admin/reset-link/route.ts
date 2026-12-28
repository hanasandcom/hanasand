import { NextRequest, NextResponse } from 'next/server'
import { identityApiUrl } from '@/utils/auth/authApiUrl'
import { clientHeaders } from '@/utils/auth/clientHeaders'

export async function POST(req: NextRequest) {
    const id = req.cookies.get('id')?.value
    const access = req.cookies.get('access_token')?.value
    if (!id || !access || req.cookies.has('impersonation_token') ||
        req.headers.get('sec-fetch-site') !== 'same-origin' || req.headers.get('content-type') !== 'application/json') {
        return NextResponse.json({ error: 'Use your own signed-in admin session.' }, { status: 403 })
    }
    const { targetId } = await req.json().catch(() => ({}))
    const response = await fetch(identityApiUrl().replace(/\/+$/, '') + '/auth/password-reset/admin-link', {
        method: 'POST', cache: 'no-store', redirect: 'error',
        headers: { ...clientHeaders(req), id, Authorization: 'Bearer ' + access, 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId }),
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok || !/^[a-f0-9]{64}$/.test(result.token)) {
        return NextResponse.json({ error: result.error || 'Identity could not issue a link.' }, { status: response.ok ? 502 : response.status })
    }
    const link = new URL('https://identity.hanasand.com/login?reset=1')
    link.hash = new URLSearchParams({ id: targetId, token: result.token }).toString()
    return NextResponse.json({ link: link.href, expiresAt: result.expiresAt }, { headers: { 'Cache-Control': 'private, no-store' } })
}
