export const columns = {
    changes: ['Dimension', 'Group', 'Prior 7d', 'Last 7d', 'Sources', 'Persists'],
    experiments: ['Days', 'Dimension', 'Group', 'Reference', 'Baseline', 'Group IDs', 'Shared', 'Added', 'Earlier'],
    sources: ['Publisher', 'Platform', 'Status', 'Captures', 'Events', 'Unique', 'First', 'Last contribution', 'Issue'],
    actors: ['Name', 'Last report', 'Sources', 'Events', 'Observations', 'Campaigns', 'Techniques', 'Software'],
    history: ['Dimension', 'Actor', 'Catalog ID', 'Name', 'Start', 'End'],
    checks: ['Measure', 'Value', 'Sample', 'Definition'],
    scores: ['Measure', 'Baseline', 'Score', 'Target', 'Unit', 'Sample'],
}
export type Tab = keyof typeof columns
export const labels: Record<Tab, string> = {
    changes: 'Weekly shifts', experiments: 'Experiments', sources: 'Sources', actors: 'Actors',
    history: 'Actor history', checks: 'Quality', scores: 'Benchmarks',
}
export const tabs = Object.keys(columns) as Tab[]
export type Row = (number | string)[]
export const studies = {
    prospective: ['Expanded registry', 'fixed list'],
    language_group: ['Non-English reporting', 'English'],
    registry: ['Discovered sources', 'other sources'],
}
type Study = { added: number, baseline: number, shared: number, comparison: number, earlier: number }
export type Report = Record<Tab, Row[]> & {
    version: string, date: string, fixed: string, assessed: string, hash: string,
    studies: Partial<Record<keyof typeof studies, [Study, Study]>>,
}

export function validReport(data: Report | null): data is Report {
    if (!data || !data.studies || typeof data.date !== 'string' || typeof data.version !== 'string') return false
    return tabs.every(tab => Array.isArray(data[tab]) && data[tab].every(row =>
        Array.isArray(row) && row.length === columns[tab].length
        && row.every(v => typeof v === 'string' || typeof v === 'number')))
        && Object.values(data.studies).every(pair => Array.isArray(pair) && pair.length === 2
            && pair.every(item => item && ['added','baseline','shared','comparison','earlier'].every(k =>
                Number.isSafeInteger(item[k as keyof Study]))))
}

const collator = new Intl.Collator('en', { numeric: true })
export function selectRows(rows: Row[], query: string, col: number, direction: number) {
    const terms = query.trim().toLowerCase().split(/\s+/)
    const result = rows.filter(row => {
        const line = row.join(' ').toLowerCase()
        return terms.every(term => line.includes(term))
    })
    if (col >= 0) result.sort((a,b) => direction * (typeof a[col] === 'number' && typeof b[col] === 'number'
        ? Number(a[col]) - Number(b[col]) : collator.compare(String(a[col]), String(b[col]))))
    return result
}
