import type { ProviderRunResult } from './types/history'

export type GlobalSite = { pending?: boolean; host: string; day: string; total: number; startedAt?: string; providerResults?: Record<string, ProviderRunResult> }

export function recentActivity<T extends {target: string; startedAt: string; resultId?: string}>(history: T[], sites: GlobalSite[], now = Date.now()) {
    const cutoff = now - 30 * 86400000
    const personal = history.filter(run => run.resultId && Date.parse(run.startedAt) >= cutoff)
    const seen = new Set(personal.map(run => {
        try { return new URL(run.target).hostname.replace(/^www\./, '') } catch { return '' }
    }))
    const global = sites.filter(site => !seen.has(site.host)).slice(0, Math.max(0, 5 - personal.length))
    return {personal,global}
}

export function recentTime(value: string, now = new Date()) {
    const date = new Date(value)
    if (!Number.isFinite(date.getTime())) return '—'
    if (value.includes('T') && date.toDateString() === now.toDateString()) {
        return date.toLocaleTimeString(undefined, {hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    }
    return date.toLocaleDateString(undefined, {month:'short',day:'numeric',timeZone:value.includes('T') ? undefined : 'UTC'})
}

export function publicHomepage(target: string, sites: GlobalSite[]) {
    try {
        const url = new URL(target)
        if (url.port || url.protocol !== 'https:' || url.href !== url.origin+'/') return
        return sites.find(site => site.host === url.hostname.replace(/^www\./,''))
    } catch { return }
}
