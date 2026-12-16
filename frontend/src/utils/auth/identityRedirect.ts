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
