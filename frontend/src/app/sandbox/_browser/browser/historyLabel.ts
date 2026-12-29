import { getDomain } from 'tldts'

export function historyParts(target: string) {
    try {
        const url = new URL(target.includes('://') ? target : 'https://' + target)
        const host = url.hostname
        if (/^https?:$/.test(url.protocol) && host) {
            if ((host === 'www.virustotal.com' || host === 'virustotal.com') && /^\/gui\/file\/[a-f0-9]{64}(?:\/|$)/i.test(url.pathname)) {
                return { domain: 'VirusTotal', prefix: '', path: ' · File report' }
            }
            const domain = getDomain(host, { allowPrivateDomains: true }) || host
            const prefix = host.slice(0, host.length - domain.length)
            return { domain, prefix: prefix === 'www.' ? '' : prefix, path: (url.port ? ':' + url.port : '') + (url.pathname === '/' ? '' : url.pathname) }
        }
    } catch { /* Older history can contain malformed targets. */ }
    return { domain: 'Unknown site', prefix: '', path: '' }
}
