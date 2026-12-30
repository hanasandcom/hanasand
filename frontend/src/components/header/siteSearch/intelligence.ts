import {indicator} from '@/components/ti/investigation'
import { loadActors } from './searchData'
import type { SearchItem } from './types'

// Unambiguous identifiers work even when the catalog and inference service are down.
export function directIntelligence(value: string): SearchItem | null {
    const input = value.trim().toLowerCase()
    const subject = indicator(input)
    if(subject && (!subject.includes('.') || /^[.\d]+$/.test(subject))){
        return {title:subject,detail:subject.includes(':')||subject.includes('.')?'IP lookup':'Hash lookup',id:'ti:'+subject,href:'/ti/'+encodeURIComponent(subject)}
    }
    const cve = /^cve[- ]?(\d{4})[- ](\d{4,})$/.exec(input)
    const group = /^(apt|fin|unc|ta|dev|storm|itg)[- ]?(\d{1,6})$/.exec(input)
    const domain = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(input)
    if (input.length > 200 || !(cve || group || domain)) return null
    const name = cve ? 'cve-' + cve[1] + '-' + cve[2]
        : group ? group[1] + (/^(dev|storm)$/.test(group[1]) ? '-' : '') + group[2] : input
    const detail = cve ? 'CVE lookup' : group ? 'Threat actor lookup' : 'Domain lookup'
    return { title: name, detail, id: 'ti:' + name, href: '/ti/' + encodeURIComponent(name) }
}

export async function intelligenceTarget(value: string, signal: AbortSignal, catalogChecked = false) {
    const query = value.trim()
    const direct = directIntelligence(query)
    if (direct) return direct.href
    if (query.length < 2 || query.length > 200 || signal.aborted) return null
    if (!catalogChecked) {
        const timeout = AbortSignal.any([signal, AbortSignal.timeout(3000)])
        const [actor] = await loadActors(query.toLowerCase(), timeout).catch(() => [])
        if (actor || signal.aborted) return actor?.href ?? null
    }
    const response = await fetch('/api/ti/search?match=intent', {
        method: 'POST', cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query }),
    })
    if (!response.ok) return null
    const { target, actors } = await response.json()
    const name = target ?? actors?.[0]?.name
    if (typeof name !== 'string' || !name || !query.toLowerCase().includes(name.toLowerCase())
        || !/[\p{L}\p{N}]/u.test(name) || /[%/\\]/.test(name)) return null
    return directIntelligence(name)?.href ?? '/ti/' + encodeURIComponent(name.toLowerCase())
}
