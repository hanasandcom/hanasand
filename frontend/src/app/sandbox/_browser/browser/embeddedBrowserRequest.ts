import { normalizeTarget } from './browserSetup'

export function embeddedBrowserRequest() {
    if (typeof window === 'undefined') return null
    const params = new URLSearchParams(window.location.search)
    if (params.get('embed') !== '1') return null
    const target = normalizeTarget(params.get('target') || '')
    if (!target) return null
    const requested = Number(params.get('timeoutSeconds'))
    const timeoutSeconds = Number.isFinite(requested) && requested > 0 ? requested : 600
    return { target, timeoutSeconds: Math.max(60, timeoutSeconds) }
}

export function embeddedSessionTimeout() {
    return embeddedBrowserRequest()?.timeoutSeconds
}

export function shouldReplaceBrowserHistory(search: string) {
    return new URLSearchParams(search).get('embed') !== '1'
}
