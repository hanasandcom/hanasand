export function historyLabel(target: string) {
    try {
        const url = new URL(target.includes('://') ? target : 'https://' + target)
        if (!/^https?:$/.test(url.protocol) || !url.hostname) return 'Unknown site'
        const host = url.hostname.toLowerCase()
        if ((host === 'www.virustotal.com' || host === 'virustotal.com') && /^\/gui\/file\/[a-f0-9]{64}(?:\/|$)/i.test(url.pathname)) {
            return 'VirusTotal · File report'
        }
        if (host.endsWith('.onion') && host.length > 30) return host.slice(0, 9) + '…' + host.slice(-13)
        return host.length > 40 ? host.slice(0, 12) + '…' + host.slice(-23) : host
    } catch {
        return 'Unknown site'
    }
}
