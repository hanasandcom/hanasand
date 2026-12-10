import { recoveryReadOnly } from '../../../../api/src/utils/recovery'
import { NextRequest, NextResponse } from 'next/server'
import { appPagePath, canonicalAppPath } from '../routes/appRoutes'
import {
    identityAuthUrl,
    isLoopbackHost,
    isStagingLocalAuthUiEnabled,
} from '../auth/identityRedirect'
import { loginRedirect, requestHostname } from './authResponses'

export function earlyProxyResponse(req: NextRequest): NextResponse | null {
    const loginResponse = authEntryResponse(req)
    if (loginResponse) return loginResponse

    const recoveryResponse = recoveryResponseFor(req)
    if (recoveryResponse) return recoveryResponse

    const visiblePath = req.nextUrl.pathname
    const canonicalPath = canonicalAppPath(visiblePath)
    if (canonicalPath !== visiblePath) {
        const url = req.nextUrl.clone()
        url.pathname = canonicalPath
        return NextResponse.redirect(url, 308)
    }

    const path = appPagePath(visiblePath)
    const pathWithSearch = `${visiblePath}${req.nextUrl.search}`
    if (
        (path === '/profile' || path.startsWith('/profile/')) &&
        (!req.cookies.get('access_token')?.value || !req.cookies.get('id')?.value)
    ) {
        if (/^\/profile\/[^/]+\/ssh-keys\/?$/.test(visiblePath))
            return loginRedirect(req, pathWithSearch, { internal: true })
        return NextResponse.rewrite(new URL('/_not-found', req.url), {
            headers: { 'Cache-Control': 'private, no-store' },
        })
    }

    if (
        (path === '/dev' || path.startsWith('/dev/')) &&
        requestHostname(req).endsWith('hanasand.com')
    )
        return NextResponse.redirect(new URL('/dashboard', req.url))

    return null
}

function authEntryResponse(req: NextRequest): NextResponse | null {
    if (!['GET', 'HEAD'].includes(req.method)) return null
    const pathname = req.nextUrl.pathname
    const stagingLocalAuthUi =
        isStagingLocalAuthUiEnabled() && !isLoopbackHost(requestHostname(req))
    const signingUp =
        pathname === '/signup' ||
        pathname === '/register' ||
        (pathname === '/login' && req.nextUrl.searchParams.get('mode') === 'signup')
    if (stagingLocalAuthUi && signingUp) {
        const url = req.nextUrl.clone()
        url.pathname = '/login'
        url.searchParams.delete('mode')
        return NextResponse.redirect(url, 307)
    }
    if (!['/login', '/signup', '/register'].includes(pathname)) return null
    if (pathname === '/login' && stagingLocalAuthUi) return NextResponse.next()
    const page =
        pathname === '/login' && req.nextUrl.searchParams.get('mode') !== 'signup'
            ? 'login'
            : 'signup'
    const requestHost = req.headers.get('host') || req.nextUrl.host
    return NextResponse.redirect(
        identityAuthUrl(page, req.nextUrl.searchParams.get('path'), requestHost),
        307,
    )
}

function recoveryResponseFor(req: NextRequest): NextResponse | null {
    const recoveryAllowedPost = req.method === 'POST' && req.nextUrl.pathname === '/api/pwned'
    const safeMethod = ['GET', 'HEAD', 'OPTIONS'].includes(req.method)
    if (recoveryAllowedPost || safeMethod || !recoveryReadOnly()) return null
    return NextResponse.json(
        {
            error: {
                code: 'recovery_read_only',
                message:
                    'Changes are paused during database recovery. Existing records remain available for viewing.',
            },
        },
        { status: 503, headers: { 'retry-after': '30', 'cache-control': 'no-store' } },
    )
}
