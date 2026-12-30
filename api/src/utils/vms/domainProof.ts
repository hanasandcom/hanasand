import { Resolver } from 'node:dns/promises'

export const gatewayHost = 'applications-gateway.hanasand.com'

export function domainName(raw: unknown) {
    if (typeof raw !== 'string') return ''
    const host = raw.trim().toLowerCase().replace(/\.$/, '')
    if (host.length > 240 || !/\.[a-z]{2,63}$/.test(host) ||
        /(^|\.)(hanasand\.com|pengeflyt\.com|localhost|internal|local|test|invalid|example|onion|arpa)$/.test(host)) return ''
    return host.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ? host : ''
}

export async function verifyDomain(host: string, token: string, dns = new Resolver({timeout: 2500, tries: 2})) {
    if (!domainName(host) || !token) return 'invalid'
    try {
        const records = await dns.resolveTxt('_hanasand.' + host)
        if (!records.some(record => record.join('') === token)) return 'ownership'
        const optional6 = (address: string): Promise<string[]> => dns.resolve6(address).catch(error => {
            if (error.code === 'ENODATA' || error.code === 'ENOTFOUND') return []
            throw error
        })
        const [target, addresses, gateway6, ipv6] = await Promise.all([
            dns.resolve4(gatewayHost), dns.resolve4(host), optional6(gatewayHost), optional6(host),
        ])
        if (!addresses.length || ipv6.some(ip => !gateway6.includes(ip)) || addresses.some(ip => !target.includes(ip))) return 'address'
        return 'verified'
    } catch (error) {
        return ['ENOTFOUND','ENODATA'].includes((error as NodeJS.ErrnoException).code || '') ? 'missing' : 'retry'
    }
}
