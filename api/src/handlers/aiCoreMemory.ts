import { randomUUID } from 'node:crypto'
import type { FastifyReply, FastifyRequest } from 'fastify'
import tokenWrapper from '#utils/auth/tokenWrapper.ts'
import { identityQueryOnce, withIdentityTransaction } from '#db'

const maxCoreMemoryBytes = 20 * 1024 * 1024
const maxMemoryItemBytes = 100_000
const contextMemoryBytes = 16_000
const contextMemoryItems = 100
const toolMemoryItems = 30
let schemaPromise: Promise<void> | null = null

type CoreMemoryRow = {
    id: string
    content: string
    created_at: string
    updated_at: string
    count: number
    used_bytes: number | string
}

export async function getAiCoreMemory(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    const userId = await authenticatedUserId(req, res)
    if (!userId) return
    await ensureSchema()

    const params = req.query as { query?: unknown, mode?: unknown, offset?: unknown } | undefined
    const query = typeof params?.query === 'string'
        ? params.query.trim().slice(0, 200)
        : ''
    const contextMode = params?.mode === 'context'
    const rawOffset = Number(params?.offset || 0)
    const offset = Number.isFinite(rawOffset) ? Math.max(0, Math.min(1_000_000, Math.floor(rawOffset))) : 0
    const limit = contextMode ? contextMemoryItems : toolMemoryItems
    const result = await identityQueryOnce(`
        SELECT id, content, created_at, updated_at,
               count(*) OVER()::integer AS count,
               sum(octet_length(content)) OVER()::bigint AS used_bytes,
               CASE WHEN $2 = '' THEN 0 ELSE ts_rank(to_tsvector('simple', content), plainto_tsquery('simple', $2)) END AS relevance
        FROM user_ai_core_memories
        WHERE user_id = $1
        ORDER BY relevance DESC, updated_at DESC
        LIMIT $3 OFFSET $4
    `, [userId, query, limit, offset])

    const items: Array<{ id: string, content: string, createdAt: string, updatedAt: string, truncated: boolean }> = []
    let byteLength = 0
    const rows = result.rows as CoreMemoryRow[]
    for (const row of rows) {
        const truncated = !contextMode && row.content.length > 1000
        const content = truncated ? `${row.content.slice(0, 1000)}…` : row.content
        const contentBytes = Buffer.byteLength(content, 'utf8')
        if (byteLength + contentBytes > contextMemoryBytes) {
            if (contextMode) continue
            break
        }
        byteLength += contentBytes
        items.push({ id: row.id, content, createdAt: row.created_at, updatedAt: row.updated_at, truncated })
    }
    const count = Number(rows[0]?.count || 0)
    const usedBytes = Number(rows[0]?.used_bytes || 0)
    const nextOffset = offset + items.length
    return res.send({ items, byteLength, usedBytes, count, nextOffset, maxBytes: maxCoreMemoryBytes })
}

export async function postAiCoreMemory(req: FastifyRequest, res: FastifyReply) {
    res.header('Cache-Control', 'private, no-store')
    const userId = await authenticatedUserId(req, res)
    if (!userId) return
    await ensureSchema()

    const body = req.body as { action?: unknown, content?: unknown, memoryId?: unknown } | undefined
    if (body?.action === 'save') {
        const content = typeof body.content === 'string' ? body.content.trim() : ''
        if (!content) return res.status(400).send({ error: 'Memory text is required.' })
        if (Buffer.byteLength(content, 'utf8') > maxMemoryItemBytes) {
            return res.status(413).send({ error: 'A memory item cannot exceed 100 KB.' })
        }
        const id = randomUUID()
        const outcome = await withIdentityTransaction(async query => {
            await query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [`ai-core-memory:${userId}`])
            const usage = await query(
                'SELECT COALESCE(sum(octet_length(content)), 0)::bigint AS bytes FROM user_ai_core_memories WHERE user_id = $1',
                [userId]
            )
            const usedBytes = Number(usage.rows[0]?.bytes || 0)
            const contentBytes = Buffer.byteLength(content, 'utf8')
            if (usedBytes + contentBytes > maxCoreMemoryBytes) return { error: 'limit' as const, usedBytes }
            await query('INSERT INTO user_ai_core_memories (id, user_id, content) VALUES ($1, $2, $3)', [id, userId, content])
            return { id, usedBytes: usedBytes + contentBytes }
        })
        if ('error' in outcome) return res.status(413).send({
            error: 'Your core memory is full (20 MB). Remove an item before saving another.',
            usedBytes: outcome.usedBytes,
            maxBytes: maxCoreMemoryBytes,
        })
        return res.send({ ok: true, id: outcome.id, usedBytes: outcome.usedBytes, maxBytes: maxCoreMemoryBytes })
    }

    if (body?.action === 'delete') {
        const memoryId = typeof body.memoryId === 'string' ? body.memoryId : ''
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(memoryId)) {
            return res.status(400).send({ error: 'Choose a valid memory item.' })
        }
        const result = await identityQueryOnce(
            'DELETE FROM user_ai_core_memories WHERE id = $1 AND user_id = $2 RETURNING id, content',
            [memoryId, userId]
        )
        return res.send({ ok: true, deleted: Boolean(result.rowCount), deletedContent: result.rows[0]?.content || null })
    }

    return res.status(400).send({ error: 'Unsupported core memory action.' })
}

async function authenticatedUserId(req: FastifyRequest, res: FastifyReply) {
    // Never accept an owner ID from the model or request body; memory scope comes only from this verified session.
    const auth = await tokenWrapper(req, res)
    const apiKeyAuth = (req as FastifyRequest & { apiKeyAuth?: unknown }).apiKeyAuth
    if (!auth.valid || !auth.id || auth.impersonating || auth.authenticatedId !== auth.id || apiKeyAuth) {
        res.status(401).send({ error: 'Sign in to use personal AI memory.' })
        return null
    }
    return auth.id
}

function ensureSchema() {
    schemaPromise ??= identityQueryOnce(`
        CREATE TABLE IF NOT EXISTS user_ai_core_memories (
            id UUID PRIMARY KEY,
            user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            content TEXT NOT NULL CHECK (length(content) > 0),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `).then(async () => {
        await identityQueryOnce(
            'CREATE INDEX IF NOT EXISTS user_ai_core_memories_owner_updated_idx ON user_ai_core_memories (user_id, updated_at DESC)'
        )
    }).then(() => undefined).catch(error => {
        schemaPromise = null
        throw error
    })
    return schemaPromise
}
