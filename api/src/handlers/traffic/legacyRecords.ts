import type { FastifyReply, FastifyRequest } from 'fastify'
import { cachedLogQuery } from '../../utils/logs/cache.ts'
import { safeTrafficQuery } from './legacyQuery.ts'

export async function getLegacyTrafficRecords(req: FastifyRequest, res: FastifyReply) {
    const query = req.query as { limit?: string, page?: string, domain?: string, search?: string, method?: string, statusClass?: string }
    const limit = Math.min(Math.max(Number(query.limit || 50), 1), 200)
    const page = Math.max(Number(query.page || 1), 1)
    const offset = (page - 1) * limit
    const domain = typeof query.domain === 'string' && query.domain.trim() ? query.domain.trim() : null
    const { search = '', method = '', statusClass = '' } = query
    if (typeof search !== 'string' || search.length > 512 || search.includes('\0') ||
        typeof method !== 'string' || method.length > 20 || method.includes('\0') ||
        typeof statusClass !== 'string' || (statusClass && !/^[2-5]$/.test(statusClass))) {
        return res.status(400).send({ error: 'Invalid traffic filter.' })
    }
    const filtered = Boolean(search.trim() || method || statusClass)
    // Read one extra match instead of counting the entire filtered history.
    const filters = filtered ? `
              AND ($4::text = '' OR strpos(lower(domain || ' ' || path || ' ' || user_agent), lower($4)) > 0)
              AND ($5::text = '' OR method = $5)
              AND ($6::int IS NULL OR status BETWEEN $6::int AND $6::int + 99)` : ''
    const params = filtered
        ? [domain, limit + 1, offset, search.trim(), method, statusClass ? Number(statusClass) * 100 : null]
        : [domain, limit, offset]
    const [records, total] = await Promise.all([
        safeTrafficQuery(`
            SELECT
                id,
                user_agent,
                domain,
                path,
                method,
                referer,
                request_time_ms AS request_time,
                status,
                country_iso,
                created_at AS timestamp
            FROM traffic_events
            WHERE ($1::text IS NULL OR domain = $1)${filters}
            ORDER BY created_at DESC, id DESC
            LIMIT $2 OFFSET $3
        `, params),
        filtered ? null : loadTrafficRecordTotal(domain),
    ])

    if (!total) return res.send({ result: records.rows.slice(0, limit), hasMore: records.rows.length > limit })
    return res.send({ result: records.rows, total: Number(total.rows[0]?.total || 0) })
}

export function loadTrafficRecordTotal(domain: string | null) {
    return cachedLogQuery(`traffic:record-total:${JSON.stringify(domain)}`, 30000, () => safeTrafficQuery(`
        SELECT COUNT(*)::bigint AS total
        FROM traffic_events
        WHERE ($1::text IS NULL OR domain = $1)
    `, [domain]))
}
