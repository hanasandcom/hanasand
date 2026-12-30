// Compare median demand in the first and last thirds of a continuous sample
// window. Exclude powered-off periods and changes of resource limits.
export function forecast(rows: VMMetrics[], name: string, now: number) {
    const seen = new Set<number>()
    const samples = rows.filter(row => {
        const time = Date.parse(row.created_at)
        if (row.name !== name || !Number.isFinite(time) || time > now || now - time > 86400000 || seen.has(time)) return false
        seen.add(time)
        return true
    }).sort((a,b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    const end = samples.at(-1)
    if (!end || end.power_state !== 'on' || now - Date.parse(end.created_at) > 15 * 60000) return null
    let start = samples.length - 1
    while (start > 0) {
        const row = samples[start - 1]
        if (row.power_state !== 'on' || row.cpu_cores !== end.cpu_cores || row.ram_total_mb !== end.ram_total_mb
            || row.disk_total_mb !== end.disk_total_mb
            || Date.parse(samples[start].created_at) - Date.parse(row.created_at) > 1800000) break
        start--
    }
    const series = samples.slice(start)
    const hours = (Date.parse(end.created_at) - Date.parse(series[0].created_at)) / 3600000
    if (series.length < 12 || hours < 1) return null
    const count = Math.floor(series.length / 3)
    const early = series.slice(0, count)
    const late = series.slice(-count)
    const median = (values: number[]) => values.sort((a,b) => a-b)[Math.floor(values.length / 2)]
    const timestamp = (row: VMMetrics) => Date.parse(row.created_at)
    const elapsed = (median(late.map(timestamp)) - median(early.map(timestamp))) / 3600000
    const horizon = Math.min(hours, 6)
    const estimate = (key: 'cpu_usage_percent' | 'ram_used_mb' | 'disk_used_mb', total: number) => {
        if (!(total > 0) || !Number.isFinite(total) || series.some(row =>
            row[key] == null || !(Number(row[key]) >= 0 && Number(row[key]) <= total))) return null
        const pct = (row: VMMetrics) => 100 * Number(row[key]) / total
        const rate = (median(late.map(pct)) - median(early.map(pct))) / elapsed
        return Math.round(Math.max(0, Math.min(100, median(late.map(pct)) + horizon * rate)))
    }
    return { hours, horizon, cpu: estimate('cpu_usage_percent', 100), memory: estimate('ram_used_mb', Number(end.ram_total_mb)),
        disk: estimate('disk_used_mb', Number(end.disk_total_mb)) }
}
