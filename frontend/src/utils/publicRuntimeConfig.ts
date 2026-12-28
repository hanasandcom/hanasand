export const publicRuntimeKeys = [
    'NEXT_PUBLIC_API', 'NEXT_PUBLIC_API_WS', 'NEXT_PUBLIC_AI_API_WS', 'NEXT_PUBLIC_AI_API_WS_FALLBACK',
    'NEXT_PUBLIC_BROWSER_API_URL', 'NEXT_PUBLIC_BROWSER_WS', 'NEXT_PUBLIC_CDN', 'NEXT_PUBLIC_CDN_WS',
    'NEXT_PUBLIC_IDENTITY_API_URL', 'NEXT_PUBLIC_INTERNAL_API', 'NEXT_PUBLIC_LINK', 'NEXT_PUBLIC_MAIL_API_BASE',
    'NEXT_PUBLIC_SCANNER_API_URL', 'NEXT_PUBLIC_SCANNER_SERVICES_PAUSED', 'NEXT_PUBLIC_SITE_URL',
    'NEXT_PUBLIC_STATUS_API_URL', 'NEXT_PUBLIC_SUPPORT_API',
] as const

export type PublicRuntimeKey = typeof publicRuntimeKeys[number]

export function publicRuntimeValue(key: PublicRuntimeKey) {
    if (typeof window !== 'undefined') return window.__HANASAND_RUNTIME_CONFIG__?.[key] || ''
    return process.env[key] || ''
}

export function publicRuntimeConfigForPage() {
    return Object.fromEntries(publicRuntimeKeys.map(key => [key, process.env[key] || ''])) as
        Record<PublicRuntimeKey, string>
}

declare global {
    interface Window {
        __HANASAND_RUNTIME_CONFIG__?: Partial<Record<PublicRuntimeKey, string>>
    }
}
