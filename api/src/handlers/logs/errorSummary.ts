import { isTransientDatabaseError, withTransaction } from '#db'
import { queryOnce } from '#db'
import { authStatusCode, expectedHttpProbePredicate, expectedTrafficProbePredicate } from './errorPredicates.ts'

export type ErrorSummarySnapshot = {
    summary: Record<string, unknown> | null
    summary_available: boolean
    summary_checked_at: string
    summary_warning?: string
}

// Historical distributions are supplemental. Cancel their own SQL transaction
// without discarding recent errors or leaving work running after a timeout.
export function createErrorSummaryReader(transaction = withTransaction, now = Date.now, background = false) {
    const entries = new Map<boolean, { snapshot?: ErrorSummarySnapshot; pending?: Promise<ErrorSummarySnapshot> }>()
    return function read(includeExpected: boolean): Promise<ErrorSummarySnapshot> {
        const entry = entries.get(includeExpected) || {}
        entries.set(includeExpected, entry)
        const snapshot = entry.snapshot
        if (snapshot && now() - Date.parse(snapshot.summary_checked_at) < (snapshot.summary_available ? 60_000 : 30_000)) return Promise.resolve(snapshot)
        if (!entry.pending) entry.pending = (async () => {
            const checkedAt = new Date(now()).toISOString()
            let summary: Record<string, unknown> | null
            try {
                summary = await transaction(async query => {
                    await query('SET TRANSACTION READ ONLY')
                    await query(`SET LOCAL statement_timeout = '${background ? '90s' : '750ms'}'; SET LOCAL lock_timeout = '100ms'; SET LOCAL max_parallel_workers_per_gather = 0`)
                    const row = await queryErrorSummary(query, includeExpected)
                    if (!row || !Number.isSafeInteger(row.total) || row.total < 0) throw new Error('Invalid historical error summary response.')
                    return row
                })
            } catch (error) {
                const code = (error as { code?: string }).code
                if (code !== '57014' && code !== '55P03' && code !== 'DB_QUEUE_FULL' && !isTransientDatabaseError(error)) throw error
                summary = null
            }
            entry.snapshot = { summary, summary_available: summary !== null, summary_checked_at: checkedAt,
                ...(summary === null ? { summary_warning: 'Historical error totals are temporarily unavailable. Recent error records are still available.' } : {}) }
            return entry.snapshot
        })().finally(() => { entry.pending = undefined })
        return entry.pending
    }
}

// Keep all-time scans off the request path. Separate the two probe scopes
// and preserve the original as-of time across a failed refresh.
export function backgroundSummaries(read: ReturnType<typeof createErrorSummaryReader>, now = Date.now, initial: Map<boolean, ErrorSummarySnapshot> = new Map()) {
    type Entry = { next: number; pending?: Promise<void>; snapshot?: ErrorSummarySnapshot }
    const cache = new Map<boolean, Entry>()
    return function load(includeExpected: boolean): ErrorSummarySnapshot {
        const entry: Entry = cache.get(includeExpected) || { next: 0, snapshot: initial.get(includeExpected) }
        cache.set(includeExpected, entry)
        if (!entry.pending && now() >= entry.next) {
            entry.pending = read(includeExpected).then(value => {
                if (value.summary_available || !entry.snapshot?.summary_available) entry.snapshot = value
                else entry.snapshot = { ...entry.snapshot, summary_warning: 'Showing earlier totals. The last refresh timed out.' }
            }).catch(error => {
                console.warn('Error summary refresh failed', error?.code)
                entry.snapshot = { ...entry.snapshot || { summary: null, summary_available: false, summary_checked_at: new Date(now()).toISOString() },
                    summary_warning: 'Could not refresh historical error totals.' }
            }).finally(() => {
                entry.next = now() + (entry.snapshot?.summary_warning ? 60_000 : 300_000)
                entry.pending = undefined
            })
        }
        return entry.snapshot || { summary: null, summary_available: false, summary_checked_at: new Date(now()).toISOString(),
            summary_warning: 'Calculating historical error totals.' }
    }
}

const persisted = new Map<boolean, ErrorSummarySnapshot>()
const readSummary = createErrorSummaryReader(withTransaction, Date.now, true)
async function refreshPersistedSummary(includeExpected: boolean) {
    const snapshot = await readSummary(includeExpected)
    if (snapshot.summary_available) {
        await queryOnce(`INSERT INTO log_error_summary_snapshots (include_expected, snapshot) VALUES ($1,$2::jsonb)
            ON CONFLICT (include_expected) DO UPDATE SET snapshot=EXCLUDED.snapshot`, [includeExpected, JSON.stringify(snapshot)])
        persisted.set(includeExpected, snapshot)
    }
    return snapshot
}
export const loadErrorSummary = backgroundSummaries(refreshPersistedSummary, Date.now, persisted)

export async function initializeErrorSummaries() {
    await queryOnce(`CREATE TABLE IF NOT EXISTS log_error_summary_snapshots (
        include_expected BOOLEAN PRIMARY KEY, snapshot JSONB NOT NULL
    )`)
    const rows = await queryOnce('SELECT include_expected, snapshot FROM log_error_summary_snapshots')
    for (const row of rows.rows) {
        const value = row.snapshot as ErrorSummarySnapshot
        if (value?.summary_available && value.summary && Number.isFinite(Date.parse(value.summary_checked_at))) persisted.set(row.include_expected, value)
    }
    // Populate the normal scope before accepting traffic on the first installation.
    if (!persisted.has(false)) await refreshPersistedSummary(false)
    const timer = setInterval(() => { loadErrorSummary(false); loadErrorSummary(true) }, 60_000)
    timer.unref()
    return () => clearInterval(timer)
}

async function queryErrorSummary(query: typeof queryOnce, includeExpected: boolean) {
    return (await query(`
            WITH raw_events AS NOT MATERIALIZED (
                SELECT normalized->'metadata'->>'surface' AS surface, NULLIF(normalized->'metadata'->>'status_code', '')::int AS status_code, normalized->'metadata'->>'error_code' AS error_code, normalized->'metadata'->>'path' AS path, event_timestamp AS created_at
                FROM events
                WHERE ingestion_id='logs' AND processing_status='processed'
                  AND normalized->'metadata'->>'category' IN ('http_response_error', 'application_error')
                  AND ($1::boolean OR NOT COALESCE(${expectedHttpProbePredicate('normalized->\'metadata\'')}, FALSE))
                UNION ALL
                SELECT 'auth', ${authStatusCode}, reason, '/api/auth/login/:id', created_at
                FROM login_events
                WHERE status <> 'success'
                UNION ALL
                SELECT 'website', status, ('http_' || status::text), path, created_at
                FROM traffic_events
                WHERE status >= 400
                  AND ($1::boolean OR NOT ${expectedTrafficProbePredicate()})
            ),
            event_counts AS (
                SELECT surface, status_code, error_code,
                    COUNT(*)::int AS count,
                    COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour')::int AS last_hour,
                    COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours')::int AS last_24h
                FROM raw_events
                GROUP BY 1, 2, 3
            ),
            stats AS (
                SELECT
                    COALESCE(SUM(count), 0)::int AS total,
                    COALESCE(SUM(last_hour), 0)::int AS last_hour,
                    COALESCE(SUM(last_24h), 0)::int AS last_24h,
                    COALESCE(SUM(count) FILTER (WHERE status_code >= 500), 0)::int AS server_errors,
                    COALESCE(SUM(count) FILTER (WHERE status_code BETWEEN 400 AND 499), 0)::int AS client_errors
                FROM event_counts
            ),
            status_counts AS (
                SELECT COALESCE(jsonb_agg(jsonb_build_object('status_code', status_code, 'count', count) ORDER BY count DESC), '[]'::jsonb) AS rows
                FROM (SELECT status_code, SUM(count)::int AS count FROM event_counts GROUP BY status_code) grouped
            ),
            surface_counts AS (
                SELECT COALESCE(jsonb_agg(jsonb_build_object('surface', surface, 'count', count) ORDER BY count DESC), '[]'::jsonb) AS rows
                FROM (SELECT COALESCE(surface, 'api') AS surface, SUM(count)::int AS count FROM event_counts GROUP BY COALESCE(surface, 'api')) grouped
            ),
            code_counts AS (
                SELECT COALESCE(jsonb_agg(jsonb_build_object('error_code', error_code, 'count', count) ORDER BY count DESC), '[]'::jsonb) AS rows
                FROM (SELECT COALESCE(NULLIF(error_code, ''), 'uncategorized') AS error_code, SUM(count)::int AS count FROM event_counts GROUP BY COALESCE(NULLIF(error_code, ''), 'uncategorized')) grouped
            )
            SELECT stats.total, stats.last_hour, stats.last_24h, stats.server_errors, stats.client_errors,
                status_counts.rows AS status_counts, surface_counts.rows AS surface_counts, code_counts.rows AS code_counts
            FROM stats, status_counts, surface_counts, code_counts
        `, [includeExpected])).rows[0]
}
