import type { AnalystWorkItem } from './pageModel'

export function groupCoverage(workItems: AnalystWorkItem[], actorQuery: boolean) {
    const groups = new Map<string, AnalystWorkItem[]>()
    const visible = workItems.filter(item => item.kind === 'activity' || item.kind === 'exposure')
    for (const item of visible.sort((a,b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))) {
        const headline = item.title.replace(/\s+-\s+[^-]{1,50}$/, '').toLowerCase().trim()
        const key = actorQuery && headline.length >= 35 ? item.timestamp.slice(0,10) + headline : item.id
        const group = groups.get(key) ?? []
        group.push(item)
        groups.set(key, group)
    }
    return [...groups.values()]
}
