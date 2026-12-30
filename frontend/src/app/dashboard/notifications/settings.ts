import type { Notice } from './feed'

export const sources = ['Cases','Monitoring','Usage'] as const
export const priorities = ['Any','High','Normal'] as const
export type Settings = { priority: typeof priorities[number], muted: Notice['kind'][] }

export function decodeSettings(raw: string | null): Settings {
    try {
        const data = JSON.parse(raw || '{}')
        if (priorities.includes(data.priority) && Array.isArray(data.muted)) {
            return { priority: data.priority, muted: sources.filter(source => data.muted.includes(source)) }
        }
    } catch { /* Default to showing every alert. */ }
    return { priority: 'Any', muted: [] }
}

export function matches(item: Notice, filter: Settings) {
    return !filter.muted.includes(item.kind) &&
        (filter.priority === 'Any' || filter.priority === (item.high ? 'High' : 'Normal'))
}
