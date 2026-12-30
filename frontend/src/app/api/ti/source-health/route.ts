import { readFile } from 'node:fs/promises'
import { NextRequest, NextResponse } from 'next/server'
import requireApiSession from '@/utils/proxy/requireApiSession'
import { healthTarget } from '@/utils/tiAdmin/healthTarget'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
    const headers = { 'cache-control': 'private, no-store' }
    if (request.cookies.get('impersonation_token')?.value || request.headers.has('x-impersonation-token')) {
        return NextResponse.json({ error: 'forbidden' }, { status: 403, headers })
    }
    const session = await requireApiSession(request)
    if ('response' in session) return session.response
    if (!session.identity.canViewInternalPages) return NextResponse.json({ error: 'forbidden' }, { status: 403, headers })
    // The upstream validates administrator status and its own single-use proof.
    const proof = request.headers.get('x-ti-device-proof')
    const token = request.cookies.get('access_token')?.value
    if (!proof || !token) return NextResponse.json({ error: 'authentication_required' }, { status: 401, headers })
    const source = request.nextUrl.searchParams.get('source')
    const url = new URL(healthTarget)
    if (source !== null) {
        if (!source.trim() || source.length > 512) return NextResponse.json({ error: 'invalid_source' }, { status: 400, headers })
        url.searchParams.set('source', source)
    }
    try {
        const response = await fetch(url.href, {
            headers: { id: session.identity.id, authorization: 'Bearer ' + token, dpop: proof },
            cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
        })
        if (response.status === 401 || response.status === 403) {
            return NextResponse.json({ error: 'forbidden' }, { status: response.status, headers })
        }
        if (response.ok && response.headers.get('content-type')?.includes('application/json')) {
            if (request.nextUrl.searchParams.get('view') === 'research') {
                await response.body?.cancel()
                const content = await readFile(/* turbopackIgnore: true */ '/run/ti-research/research.json', 'utf8')
                return new NextResponse(content, { headers: { ...headers, 'content-type': 'application/json' } })
            }
            return new NextResponse(response.body, { headers: { ...headers, 'content-type': 'application/json' } })
        }
    } catch {
        // Keep upstream errors private.
    }
    return NextResponse.json({ error: 'unavailable' }, { status: 503, headers })
}
