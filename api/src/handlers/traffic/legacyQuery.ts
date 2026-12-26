import { queryOnce, withTransaction } from '#db'
import { cachedLogQuery, restoreLogSnapshot } from '../../utils/logs/cache.ts'

let durableReady = false
let analyticsQueue: Promise<unknown> = Promise.resolve()

export async function safeTrafficQuery(
    query: string,
    params: Array<string | number | boolean | string[] | Date | null> = [],
) {
    const aggregate = query.includes('traffic_aggregate_events')
    const load = async () => {
        try {
            const result = aggregate
                ? await withTransaction(async execute => {
                    await execute('SET LOCAL work_mem=\'64MB\'')
                    await execute('SET LOCAL statement_timeout=\'30s\'')
                    return execute(query, params)
                })
                : await queryOnce(query, params)
            return { ...result, sampled_at: new Date().toISOString() }
        } catch (error) {
            throw Object.assign(
                new Error('Traffic statistics are temporarily unavailable', { cause: error }),
                { statusCode: 503 },
            )
        }
    }

    if (!aggregate && !/COUNT\(\*\)/i.test(query)) return cachedLogQuery('traffic:recent:' + query.replace(/\s+/g, ' ').trim() + JSON.stringify(params), 2000, load)
    const key = 'traffic:' + query.replace(/\s+/g, ' ').trim() + JSON.stringify(params)
    return cachedLogQuery(key, 30000, () => {
        const update = async () => {
            const value = await load()
            if (durableReady) await queryOnce(`INSERT INTO traffic_query_snapshots (key,value,updated_at) VALUES ($1,$2::jsonb,NOW())
                ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value,updated_at=EXCLUDED.updated_at`, [key, JSON.stringify(value)]).catch(() => console.warn('Traffic snapshot persistence failed; returning fresh result.'))
            return value
        }
        const pending = analyticsQueue.then(update, update)
        analyticsQueue = pending.catch(() => {})
        return pending
    })
}

export async function initializeTrafficSnapshots() {
    await queryOnce(`CREATE TABLE IF NOT EXISTS traffic_query_snapshots (key TEXT PRIMARY KEY, value JSONB NOT NULL, updated_at TIMESTAMPTZ NOT NULL)`)
    await queryOnce("DELETE FROM traffic_query_snapshots WHERE updated_at < NOW()-INTERVAL '5 minutes'")
    const snapshots = await queryOnce("SELECT key,value,updated_at FROM traffic_query_snapshots ORDER BY updated_at DESC LIMIT 128")
    for (const row of snapshots.rows) restoreLogSnapshot(row.key, row.value, new Date(row.updated_at).getTime())
    durableReady = true
}
