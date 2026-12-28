import { publicRuntimeValue } from '@/utils/publicRuntimeConfig'

const defaultAuthApiUrl = 'https://api.hanasand.com/api'

export function authApiUrl() {
    const serverConfigured =
        process.env.FRONTEND_AUTH_API ||
        process.env.FRONTEND_INTERNAL_API ||
        process.env.INTERNAL_API
    if (serverConfigured) return serverConfigured

    const configured = publicRuntimeValue('NEXT_PUBLIC_API') || defaultAuthApiUrl
    return isLoopbackApiUrl(configured) && process.env.NODE_ENV === 'production'
        ? defaultAuthApiUrl
        : configured
}

export function identityApiUrl(request?: { headers: { get(name: string): string | null } }) {
    const host = request?.headers.get('host')
    if (isLocalDevelopmentHost(host)) return defaultAuthApiUrl
    return process.env.FRONTEND_IDENTITY_API || authApiUrl()
}

function isLocalDevelopmentHost(host: string | null | undefined) {
    if (process.env.NODE_ENV === 'production' || !host) return false
    const hostname = host.startsWith('[') ? host.slice(1, host.indexOf(']')) : host.split(':')[0]
    return ['localhost', '127.0.0.1', '::1'].includes(hostname.toLowerCase())
}

function isLoopbackApiUrl(value: string) {
    try {
        const url = new URL(value)
        return url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    } catch {
        return false
    }
}
