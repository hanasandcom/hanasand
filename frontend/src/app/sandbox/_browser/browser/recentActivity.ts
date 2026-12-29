export type GlobalSite = { host: string; day: string; total: number }

export function recentActivity<T extends {target: string; startedAt: string; resultId?: string}>(history: T[], sites: GlobalSite[], now = Date.now()) {
    const cutoff = now - 30 * 86400000
    const personal = history.filter(run => run.resultId && Date.parse(run.startedAt) >= cutoff)
    const seen = new Set(personal.map(run => {
        try { return new URL(run.target).hostname.replace(/^www\./, '') } catch { return '' }
    }))
    const global = sites.filter(site => !seen.has(site.host)).slice(0, Math.max(0, 5 - personal.length))
    return {personal,global}
}
