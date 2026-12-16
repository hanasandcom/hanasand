import { safeRedirectPath } from './safeRedirectPath'

const identityOrigin = 'https://identity.hanasand.com'
const appOrigin = 'https://hanasand.com'

export function identityLoginHrefForCurrentPage(
    origin: string,
    pathname: string,
    search = '',
): string {
    const current = new URL(origin)
    const localOrigin =
        (current.hostname === 'localhost' || current.hostname === '127.0.0.1') &&
        current.port === '3000'
            ? current.origin
            : appOrigin
    const path = safeRedirectPath(`${pathname}${search}`)
    const returnTo = new URL(path, localOrigin).toString()
    return `${identityOrigin}/login?returnTo=${encodeURIComponent(returnTo)}`
}

export function isStagingLocalAuthUiEnabled(value = process.env.HANASAND_STAGING_LOCAL_AUTH_UI) {
    return value === '1'
}

export function isLocalLoginUiEnabled(host: string | null | undefined) {
    return (isStagingLocalAuthUiEnabled() && !isLoopbackHost(host)) ||
        (process.env.NODE_ENV === 'development' && isLoopbackHost(host))
}

export function isLoopbackHost(host: string | null | undefined) {
    if (!host) return false
    const value = host.split(',')[0].trim()
    const hostname = value.startsWith('[')
        ? value.slice(1, value.indexOf(']'))
        : value.split(':')[0]
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1'
}

export function identityAuthUrl(
    page: 'login' | 'signup',
    nextPath: unknown,
    requestHost?: string | null,
): string {
    const path = safeRedirectPath(nextPath)
    const returnTo = new URL(path, localDevelopmentOrigin(requestHost) || appOrigin).toString()
    return `${identityOrigin}/${page}?returnTo=${encodeURIComponent(returnTo)}`
}

function localDevelopmentOrigin(host: string | null | undefined) {
    if (!host) return null
    const normalizedHost = host.trim().toLowerCase()
    if (normalizedHost === 'localhost:3000' || normalizedHost === '127.0.0.1:3000')
        return `http://${normalizedHost}`
    return null
}
