import { estimate, starter, type Package } from '../../pricing/estimate'

export function forecast(meter: {startsAt?: string, resetsAt?: string, used: number | null}, now = Date.now()) {
    const start = Date.parse(meter.startsAt || '')
    const end = Date.parse(meter.resetsAt || '')
    if (meter.used == null || !Number.isFinite(start) || !Number.isFinite(end) || now >= end || now-start < 86400000) return null
    return Math.ceil(meter.used * (end-start) / (now-start))
}

type Reading = Parameters<typeof forecast>[0] & {key: string, limit: number | null}

const scaled = [
    ['ai','aiTokens',1_000_000],
    ['logs','logBytes',1_000_000_000],
    ['browser','browser',1],
    ['checks','checks',1],
] as const

// Keep purchased capacity for non-metered products and stale readings.
// Only resize after a week of activity, allowing 20% room above the projection.
export function comparePackage(current: Package, price: number, meters: Reading[], now = Date.now()) {
    const limits = {...starter}
    for (const key of Object.keys(starter) as (keyof Package)[]) limits[key] = current[key]
    if (!estimate(limits) || !Number.isFinite(price)) return null
    const changes: string[] = []
    const names = {ai:'AI tokens (millions)',logs:'Logs (GB)',browser:'Sandbox runs',checks:'Load tests'}
    for (const [key,meterKey,scale] of scaled) {
        const meter = meters.find(m=>m.key===meterKey)
        if (!meter || meter.limit!==limits[key]*scale || now-Date.parse(meter.startsAt || '')<7*86400000) continue
        const expected = forecast(meter,now)
        if (expected == null || expected < 0) continue
        const floor = key==='ai' ? starter.ai*limits.seats : starter[key]
        const target = Math.max(floor,Math.ceil(expected*1.2/scale))
        if (target>=limits[key]) continue
        changes.push(names[key]+' '+limits[key]+' → '+target)
        limits[key] = target
    }
    const quote = estimate(limits)
    if (!quote || quote.total>=price || !changes.length) return null
    return {name:quote.name, total:quote.total, saving:price-quote.total, limits, changes}
}

export function warnings(meters: Reading[], threshold: number) {
    return meters.filter(m=>threshold>0 && m.used!=null && m.limit!=null && m.limit>0 && m.used*100>=threshold*m.limit)
}

type Row = {member?: string,project?: string,runs?: number,input: number,output: number,cost?: number}
export function splitUsage(rows: Row[], key: 'member'|'project') {
    const groups = new Map<string,{name: string,tokens: number,runs: number,cost: number|null}>()
    for (const row of rows) {
        const name = row[key] || 'Unattributed'
        const group = groups.get(name) ?? {name,tokens:0,runs:0,cost:0}
        group.runs += row.runs ?? 1
        group.tokens += Number(row.input)+Number(row.output)
        group.cost = group.cost==null || row.cost==null ? null : group.cost+row.cost
        groups.set(name,group)
    }
    return [...groups.values()].sort((a,b)=>b.tokens-a.tokens)
}
