import packagejson from '../package.json'
import { publicRuntimeValue } from './utils/publicRuntimeConfig'

const defaultPublicApiUrl = 'https://api.hanasand.com/api'
const defaultSupportApiUrl = 'https://support.hanasand.com/api'
const defaultPublicCdnUrl = 'https://cdn.hanasand.com/api'
const configuredPublicApiUrl = publicRuntimeValue('NEXT_PUBLIC_API') || defaultPublicApiUrl
const publicApiUrl = process.env.NODE_ENV === 'production' && isLocalUrl(configuredPublicApiUrl)
    ? defaultPublicApiUrl
    : configuredPublicApiUrl
const internalApiUrl =
    process.env.FRONTEND_INTERNAL_API ||
    process.env.INTERNAL_API ||
    publicApiUrl
const internalAiApiUrl = process.env.FRONTEND_INTERNAL_AI_API ||
    (process.env.NODE_ENV === 'production' ? 'http://ai:19182/api' : publicApiUrl)
const publicAiWebsocketUrl = publicRuntimeValue('NEXT_PUBLIC_AI_API_WS')
const internalCdnUrl =
    process.env.FRONTEND_INTERNAL_CDN ||
    process.env.INTERNAL_CDN ||
    ''

const config = {
    url: {
        api: resolveApiUrl(),
        ai: typeof window === 'undefined' ? internalAiApiUrl : publicApiUrl,
        support: publicRuntimeValue('NEXT_PUBLIC_SUPPORT_API') || defaultSupportApiUrl,
        support_wss: toWsUrl(publicRuntimeValue('NEXT_PUBLIC_SUPPORT_API') || defaultSupportApiUrl).replace(/^http/, 'ws'),
        auth: process.env.FRONTEND_AUTH_API || internalApiUrl,
        api_wss: publicRuntimeValue('NEXT_PUBLIC_API_WS') || 'wss://api.hanasand.com/api/ws',
        api_client_wss: publicAiWebsocketUrl || toWsUrl(resolveApiUrl()),
        api_client_wss_fallback: publicRuntimeValue('NEXT_PUBLIC_AI_API_WS_FALLBACK') || 'wss://api.hanasand.com/api',
        cdn_wss: publicRuntimeValue('NEXT_PUBLIC_CDN_WS') || toWsUrl(resolveCdnUrl()).replace(/\/api$/, '/api/ws'),
        cdn: resolveCdnUrl(),
        internal: publicRuntimeValue('NEXT_PUBLIC_INTERNAL_API') || process.env.INTERNAL_API || internalApiUrl,
        link: publicRuntimeValue('NEXT_PUBLIC_LINK') || 'https://hanasand.com/g',
    },
    version: packagejson.version,
    abortTimeout: 3000
}

export default config

function resolveApiUrl() {
    if (typeof window === 'undefined') {
        return internalApiUrl
    }

    const { hostname, protocol } = window.location
    if (configuredPublicApiUrl !== defaultPublicApiUrl && !shouldIgnoreBrowserPublicApi(configuredPublicApiUrl, hostname)) {
        return configuredPublicApiUrl
    }

    if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return `${protocol}//${hostname}:8080/api`
    }

    return publicApiUrl
}

function resolveCdnUrl() {
    if (typeof window === 'undefined') {
        const configured = publicRuntimeValue('NEXT_PUBLIC_CDN')
        if (configured) {
            return configured
        }

        if (internalCdnUrl) {
            return internalCdnUrl
        }

        if (internalApiUrl) {
            return internalApiUrl
        }

        return defaultPublicCdnUrl
    }

    const configured = publicRuntimeValue('NEXT_PUBLIC_CDN')
    if (configured) {
        return configured
    }

    const { hostname, protocol } = window.location
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
        return `${protocol}//${hostname}:8080/api`
    }

    return defaultPublicCdnUrl
}

function toWsUrl(url: string) {
    if (url.startsWith('https://')) {
        return `wss://${url.slice('https://'.length)}`
    }

    if (url.startsWith('http://')) {
        return `ws://${url.slice('http://'.length)}`
    }

    return url
}

function isLocalUrl(url: string) {
    try {
        const parsed = new URL(url)
        return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === 'api'
    } catch {
        return false
    }
}

function shouldIgnoreBrowserPublicApi(url: string, hostname: string) {
    return process.env.NODE_ENV === 'production'
        && isLocalUrl(url)
        && hostname !== 'localhost'
        && hostname !== '127.0.0.1'
}
