import type { FastifyReply, FastifyRequest } from 'fastify'
import { randomUUID } from 'node:crypto'
import { queryOnce, withTransaction } from '#db'
import { hanasandOrganizationSession, thesisCredentials } from '#utils/thesisAccess.ts'

const tables = {
    drafts: 'studio_music_drafts',
    music: 'studio_music',
    effects: 'studio_sound_effects',
} as const
const defaultMusicCategories = [
    'Game',
    'Instrumental',
    'Vocals',
    'Sound Effects',
    'Ambient',
    'Cinematic',
    'Orchestral',
    'Electronic',
    'Nature',
    'Fantasy',
]
type Bucket = keyof typeof tables
let schemaReady: Promise<void> | undefined

async function ensureSchema() {
    if (!schemaReady)
        schemaReady = (async () => {
            for (const table of Object.values(tables))
                await queryOnce(`CREATE TABLE IF NOT EXISTS ${table} (
            id UUID PRIMARY KEY, task_id TEXT UNIQUE, title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 240),
            prompt TEXT NOT NULL DEFAULT '' CHECK (length(prompt) <= 4000), lyrics TEXT NOT NULL DEFAULT '' CHECK (length(lyrics) <= 12000),
            mime_type TEXT NOT NULL CHECK (mime_type IN ('audio/mpeg','audio/wav','audio/flac','audio/ogg','audio/mp4')),
            audio_data BYTEA NOT NULL CHECK (octet_length(audio_data) BETWEEN 1 AND 52428800), duration_seconds REAL,
            parameters JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(parameters) = 'object'),
            categories JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(categories) = 'array'),
            archived_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`)
            for (const table of Object.values(tables))
                await queryOnce(
                    `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS categories JSONB NOT NULL DEFAULT '[]'::jsonb`,
                )
            await queryOnce(`CREATE TABLE IF NOT EXISTS studio_music_categories (
            user_id TEXT NOT NULL, label TEXT NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 40),
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (user_id, label))`)
            await queryOnce(
                'CREATE UNIQUE INDEX IF NOT EXISTS studio_music_categories_unique_label ON studio_music_categories (user_id, lower(label))',
            )
            await queryOnce(`CREATE TABLE IF NOT EXISTS studio_music_preferences (
            user_id TEXT PRIMARY KEY,
            preferences JSONB NOT NULL DEFAULT '{"bpm":72,"duration":135,"thinking":false}'::jsonb,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`)
        })().catch(error => {
            schemaReady = undefined
            throw error
        })
    return schemaReady
}

export async function getStudioMusicPreferences(req: FastifyRequest, res: FastifyReply) {
    try {
        if (!(await member(req, res))) return res
        await ensureSchema()
        const { id } = thesisCredentials(req)
        const result = await queryOnce(
            'SELECT preferences FROM studio_music_preferences WHERE user_id = $1',
            [id],
        )
        return res.header('Cache-Control', 'no-store').send({
            preferences: result.rows[0]?.preferences || {
                bpm: 72,
                duration: 135,
                thinking: false,
            },
        })
    } catch (error) {
        req.log.error(error)
        return res.status(500).send({ error: 'Music preferences could not be loaded.' })
    }
}

export async function saveStudioMusicPreferences(req: FastifyRequest, res: FastifyReply) {
    try {
        if (!(await member(req, res))) return res
        await ensureSchema()
        const { id } = thesisCredentials(req)
        const body = req.body as Record<string, unknown> | null
        const bpm = Number.isInteger(body?.bpm)
            ? Math.min(200, Math.max(40, Number(body?.bpm)))
            : 72
        const allowedDurations = new Set([15, 30, 60, 120, 135, 150])
        const duration = allowedDurations.has(Number(body?.duration)) ? Number(body?.duration) : 135
        const preferences = { bpm, duration, thinking: body?.thinking === true }
        await queryOnce(
            `INSERT INTO studio_music_preferences (user_id, preferences) VALUES ($1, $2::jsonb)
            ON CONFLICT (user_id) DO UPDATE SET preferences = EXCLUDED.preferences, updated_at = NOW()`,
            [id, JSON.stringify(preferences)],
        )
        return res.header('Cache-Control', 'no-store').send({ preferences })
    } catch (error) {
        req.log.error(error)
        return res.status(500).send({ error: 'Music preferences could not be saved.' })
    }
}

async function member(req: FastifyRequest, res: FastifyReply) {
    const { id, token, deviceProof } = thesisCredentials(req)
    const session = await hanasandOrganizationSession(id, token, deviceProof, req)
    if (!session) {
        res.status(401).send({ error: 'A valid session is required.' })
        return false
    }
    if (!session.organizationMember) {
        res.status(403).send({ error: 'Hanasand organization membership is required.' })
        return false
    }
    return true
}
function isBucket(value: unknown): value is Bucket {
    return typeof value === 'string' && value in tables
}

export async function listStudioMusic(req: FastifyRequest, res: FastifyReply) {
    try {
        if (!(await member(req, res))) return res
        await ensureSchema()
        const bucket = (req.query as { bucket?: string } | undefined)?.bucket || 'drafts'
        const archived = bucket === 'archived'
        if (!archived && !isBucket(bucket))
            return res.status(400).send({ error: 'Unknown library section.' })
        for (const table of Object.values(tables))
            await queryOnce(`DELETE FROM ${table} WHERE archived_at < NOW() - INTERVAL '48 hours'`)
        const sql = archived
            ? `SELECT id, title, prompt, lyrics, duration_seconds, parameters, archived_at, created_at,
                    $$drafts$$ AS bucket FROM studio_music_drafts WHERE archived_at IS NOT NULL
                UNION ALL
                SELECT id, title, prompt, lyrics, duration_seconds, parameters, archived_at, created_at,
                    $$music$$ AS bucket FROM studio_music WHERE archived_at IS NOT NULL
                UNION ALL
                SELECT id, title, prompt, lyrics, duration_seconds, parameters, archived_at, created_at,
                    $$effects$$ AS bucket FROM studio_sound_effects WHERE archived_at IS NOT NULL
                ORDER BY archived_at DESC`
            : `SELECT id, title, prompt, lyrics, duration_seconds, parameters, archived_at, created_at,
                    '${bucket}' AS bucket FROM ${tables[bucket as Bucket]}
                WHERE archived_at IS NULL ORDER BY created_at DESC`
        const { rows } = await queryOnce(sql)
        const { id: userId } = thesisCredentials(req)
        const custom = await queryOnce(
            'SELECT label FROM studio_music_categories WHERE user_id = $1 ORDER BY lower(label)',
            [userId],
        )
        const customLabels = custom.rows.map(row => String(row.label))
        for (const row of rows) {
            const categories = normalizeCategories(row.categories)
            if (categories.length) continue
            row.categories = inferMusicCategories(
                String(row.prompt || ''),
                String(row.lyrics || ''),
                row.bucket === 'effects' ? 'effects' : 'drafts',
                customLabels,
            )
        }
        return res.header('Cache-Control', 'no-store').send({ items: rows })
    } catch (error) {
        req.log.error(error)
        return res.status(500).send({ error: 'Music library could not be loaded.' })
    }
}

export async function saveStudioMusicDraft(req: FastifyRequest, res: FastifyReply) {
    try {
        if (!(await member(req, res))) return res
        await ensureSchema()
        const body = req.body as Record<string, unknown> | null
        const taskId = typeof body?.taskId === 'string' ? body.taskId.slice(0, 200) : ''
        const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 240) : ''
        const prompt = typeof body?.prompt === 'string' ? body.prompt.slice(0, 4000) : ''
        const lyrics = typeof body?.lyrics === 'string' ? body.lyrics.slice(0, 12000) : ''
        const mime = body?.mimeType
        const encoded = body?.audioBase64
        const allowed = ['audio/mpeg', 'audio/wav', 'audio/flac', 'audio/ogg', 'audio/mp4']
        if (
            !taskId ||
            !title ||
            typeof encoded !== 'string' ||
            !allowed.includes(String(mime)) ||
            encoded.length > 70_000_000
        )
            return res.status(400).send({ error: 'Generated audio payload is invalid.' })
        const audio = Buffer.from(encoded, 'base64')
        if (!audio.length || audio.length > 52_428_800)
            return res.status(413).send({ error: 'Audio must be 50 MB or smaller.' })
        const parameters =
            body?.parameters && typeof body.parameters === 'object'
                ? JSON.stringify(body.parameters)
                : '{}'
        const duration =
            typeof body?.durationSeconds === 'number' && Number.isFinite(body.durationSeconds)
                ? body.durationSeconds
                : null
        const { id: userId } = thesisCredentials(req)
        const custom = await queryOnce(
            'SELECT label FROM studio_music_categories WHERE user_id = $1',
            [userId],
        )
        const categories = inferMusicCategories(
            prompt,
            lyrics,
            'drafts',
            custom.rows.map(row => String(row.label)),
        )
        const id = randomUUID()
        const result = await queryOnce(
            `INSERT INTO studio_music_drafts (
                id, task_id, title, prompt, lyrics, mime_type, audio_data, duration_seconds, parameters, categories
            ) VALUES ($1, $2, $3, $4, $5, $6, decode($7, 'base64'), $8, $9::jsonb, $10::jsonb)
            ON CONFLICT (task_id) DO UPDATE SET task_id = EXCLUDED.task_id
            RETURNING id, title, prompt, lyrics, duration_seconds, parameters, categories, created_at`,
            [
                id,
                taskId,
                title,
                prompt,
                lyrics,
                String(mime),
                audio.toString('base64'),
                duration,
                parameters,
                JSON.stringify(categories),
            ],
        )
        return res.status(201).header('Cache-Control', 'no-store').send({ item: result.rows[0] })
    } catch (error) {
        req.log.error(error)
        return res.status(500).send({ error: 'Generated audio could not be saved.' })
    }
}

export async function mutateStudioMusic(req: FastifyRequest, res: FastifyReply) {
    try {
        if (!(await member(req, res))) return res
        await ensureSchema()
        const { bucket: rawBucket, id } = req.params as { bucket: string; id: string }
        if (!isBucket(rawBucket) || !/^[0-9a-f-]{36}$/i.test(id))
            return res.status(400).send({ error: 'Invalid library item.' })
        const body = req.body as {
            action?: string
            destination?: string
            title?: string
            prompt?: string
            categories?: unknown
        } | null
        if (body?.action === 'rename') {
            const title =
                typeof body.title === 'string'
                    ? body.title.trim().replace(/\s+/g, ' ').slice(0, 80)
                    : ''
            if (!title || title.split(' ').length > 5)
                return res.status(400).send({ error: 'Title must be between 1 and 5 words.' })
            const custom = await queryOnce(
                'SELECT label FROM studio_music_categories WHERE user_id = $1',
                [thesisCredentials(req).id],
            )
            const allowed = new Set(
                [...defaultMusicCategories, ...custom.rows.map(row => String(row.label))].map(
                    value => value.toLocaleLowerCase(),
                ),
            )
            const requestedCategories = Array.isArray(body.categories)
                ? body.categories
                    .filter((value): value is string => typeof value === 'string')
                    .map(value => value.trim())
                    .filter(value => allowed.has(value.toLocaleLowerCase()))
                : []
            const existing = requestedCategories.length
                ? await queryOnce(`SELECT categories FROM ${tables[rawBucket]} WHERE id = $1`, [id])
                : null
            const existingCategories = Array.isArray(existing?.rows[0]?.categories)
                ? existing.rows[0].categories.filter(
                    (value: unknown): value is string => typeof value === 'string',
                )
                : []
            const categories = requestedCategories.length
                ? [
                    ...new Map(
                        [...existingCategories, ...requestedCategories].map(value => [
                            value.toLocaleLowerCase(),
                            value,
                        ]),
                    ).values(),
                ].slice(0, 12)
                : null
            const result = categories
                ? await queryOnce(
                    `UPDATE ${tables[rawBucket]} SET title = $2, categories = $3::jsonb WHERE id = $1 RETURNING id, title, categories`,
                    [id, title, JSON.stringify(categories)],
                )
                : await queryOnce(
                    `UPDATE ${tables[rawBucket]} SET title = $2 WHERE id = $1 RETURNING id, title`,
                    [id, title],
                )
            return result.rowCount
                ? res.send({ item: result.rows[0] })
                : res.status(404).send({ error: 'Item not found.' })
        }
        if (body?.action === 'edit' && rawBucket === 'drafts') {
            const title =
                typeof body.title === 'string'
                    ? body.title.trim().replace(/\s+/g, ' ').slice(0, 80)
                    : ''
            const prompt = typeof body.prompt === 'string' ? body.prompt.trim().slice(0, 4000) : ''
            if (!title || title.split(' ').length > 5)
                return res.status(400).send({ error: 'Title must be between 1 and 5 words.' })
            if (typeof body.prompt !== 'string' || body.prompt.length > 4000)
                return res.status(400).send({ error: 'Prompt must be 4,000 characters or fewer.' })
            const { id: userId } = thesisCredentials(req)
            const custom = await queryOnce(
                'SELECT label FROM studio_music_categories WHERE user_id = $1',
                [userId],
            )
            const allowed = new Set(
                [...defaultMusicCategories, ...custom.rows.map(row => String(row.label))].map(
                    value => value.toLocaleLowerCase(),
                ),
            )
            const categories = Array.isArray(body.categories)
                ? [
                    ...new Set(
                        body.categories
                            .filter((value): value is string => typeof value === 'string')
                            .map(value => value.trim())
                            .filter(value => allowed.has(value.toLocaleLowerCase())),
                    ),
                ].slice(0, 12)
                : []
            const result = await queryOnce(
                `UPDATE ${tables.drafts}
                 SET title = $2, prompt = $3, categories = $4::jsonb
                 WHERE id = $1 AND archived_at IS NULL
                 RETURNING id, title, prompt, lyrics, categories`,
                [id, title, prompt, JSON.stringify(categories)],
            )
            return result.rowCount
                ? res.send({ item: result.rows[0] })
                : res.status(404).send({ error: 'Draft not found.' })
        }
        if (body?.action === 'archive') {
            const result = await queryOnce(
                `UPDATE ${tables[rawBucket]} SET archived_at = NOW() WHERE id = $1 AND archived_at IS NULL RETURNING id`,
                [id],
            )
            return result.rowCount
                ? res.send({ ok: true })
                : res.status(404).send({ error: 'Item not found.' })
        }
        if (body?.action === 'restore') {
            const result = await queryOnce(
                `UPDATE ${tables[rawBucket]} SET archived_at = NULL
                 WHERE id = $1 AND archived_at >= NOW() - INTERVAL '48 hours'
                 RETURNING id`,
                [id],
            )
            return result.rowCount
                ? res.send({ ok: true })
                : res.status(410).send({ error: 'The 48-hour restore window has expired.' })
        }
        if (
            body?.action === 'move' &&
            isBucket(body.destination) &&
            rawBucket === 'drafts' &&
            body.destination !== 'drafts'
        ) {
            const destination = tables[body.destination]
            const moved = await withTransaction(async query => {
                const source = await query(
                    `SELECT * FROM ${tables.drafts} WHERE id = $1 AND archived_at IS NULL FOR UPDATE`,
                    [id],
                )
                if (!source.rows[0]) return false
                const row = source.rows[0]
                await query(
                    `INSERT INTO ${destination} (
                        id, task_id, title, prompt, lyrics, mime_type, audio_data,
                        duration_seconds, parameters, categories, created_at
                    )
                    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
                    [
                        row.id,
                        row.task_id,
                        row.title,
                        row.prompt,
                        row.lyrics,
                        row.mime_type,
                        row.audio_data,
                        row.duration_seconds,
                        row.parameters,
                        row.categories,
                        row.created_at,
                    ],
                )
                await query('DELETE FROM studio_music_drafts WHERE id = $1', [id])
                return true
            })
            return moved
                ? res.send({ ok: true })
                : res.status(404).send({ error: 'Draft not found.' })
        }
        return res.status(400).send({ error: 'Unsupported library action.' })
    } catch (error) {
        req.log.error(error)
        return res.status(500).send({ error: 'Library item could not be updated.' })
    }
}

export async function listStudioMusicCategories(req: FastifyRequest, res: FastifyReply) {
    try {
        if (!(await member(req, res))) return res
        await ensureSchema()
        const { id } = thesisCredentials(req)
        const result = await queryOnce(
            'SELECT label FROM studio_music_categories WHERE user_id = $1 ORDER BY lower(label)',
            [id],
        )
        const customCategories = result.rows.map(row => String(row.label))
        return res.header('Cache-Control', 'no-store').send({
            categories: [...defaultMusicCategories, ...customCategories],
            customCategories,
        })
    } catch (error) {
        req.log.error(error)
        return res.status(500).send({ error: 'Music categories could not be loaded.' })
    }
}

export async function mutateStudioMusicCategories(req: FastifyRequest, res: FastifyReply) {
    try {
        if (!(await member(req, res))) return res
        await ensureSchema()
        const { id } = thesisCredentials(req)
        const body = req.body as { action?: string; label?: string } | null
        const label = typeof body?.label === 'string' ? body.label.trim().replace(/\s+/g, ' ') : ''
        if (
            defaultMusicCategories.some(
                category => category.toLocaleLowerCase() === label.toLocaleLowerCase(),
            )
        )
            return res.status(409).send({ error: 'That category is already built in.' })
        if (!label || label.length > 40 || !/^[\p{L}\p{N}][\p{L}\p{N} '&+/-]*$/u.test(label))
            return res.status(400).send({
                error: 'Use a category name of up to 40 letters, numbers, spaces, or simple punctuation.',
            })
        if (body?.action === 'create') {
            const result = await queryOnce(
                'INSERT INTO studio_music_categories (user_id, label) VALUES ($1, $2) ON CONFLICT DO NOTHING RETURNING label',
                [id, label],
            )
            if (!result.rowCount)
                return res.status(409).send({ error: 'That category already exists.' })
            return res.status(201).send({ category: result.rows[0].label })
        }
        if (body?.action === 'delete') {
            await queryOnce(
                'DELETE FROM studio_music_categories WHERE user_id = $1 AND lower(label) = lower($2)',
                [id, label],
            )
            return res.send({ ok: true })
        }
        return res.status(400).send({ error: 'Choose create or delete.' })
    } catch (error) {
        req.log.error(error)
        return res.status(500).send({ error: 'Music categories could not be updated.' })
    }
}

function normalizeCategories(value: unknown): string[] {
    return Array.isArray(value)
        ? value.filter((category): category is string => typeof category === 'string')
        : []
}

function inferMusicCategories(
    prompt: string,
    lyrics: string,
    bucket: Bucket,
    custom: string[],
): string[] {
    const source = `${prompt} ${lyrics}`.toLocaleLowerCase()
    const categories: string[] = []
    const add = (label: string) => {
        if (
            !categories.some(category => category.toLocaleLowerCase() === label.toLocaleLowerCase())
        )
            categories.push(label)
    }
    if (bucket === 'effects' || /\b(sound effect|sfx|foley|soundscape)\b/.test(source))
        add('Sound Effects')
    if (
        /\b(game|video game|gameplay|level|quest|boss|rpg|menu theme|loop[- ]friendly)\b/.test(
            source,
        )
    )
        add('Game')
    if (/\b(vocal|vocals|sing|singer|choir|lyrics)\b/.test(source) || lyrics.trim()) add('Vocals')
    else add('Instrumental')
    const rules: Array<[string, RegExp]> = [
        ['Ambient', /\b(ambient|ambience|atmospheric|drone|soundscape)\b/],
        ['Cinematic', /\b(cinematic|film score|trailer|dramatic)\b/],
        ['Orchestral', /\b(orchestral|orchestra|strings|brass|symphonic)\b/],
        ['Electronic', /\b(electronic|synth|synthesizer|chiptune|synthwave)\b/],
        ['Nature', /\b(nature|forest|rain|ocean|river|wind|birds|wildlife)\b/],
        ['Fantasy', /\b(fantasy|magical|enchanted|mythic|medieval)\b/],
    ]
    for (const [label, pattern] of rules) if (pattern.test(source)) add(label)
    for (const label of custom) {
        const words = label
            .toLocaleLowerCase()
            .split(/\s+/)
            .filter(word => word.length > 2)
        if (words.length && words.every(word => source.includes(word))) add(label)
    }
    return categories
}

export async function getStudioMusicAudio(req: FastifyRequest, res: FastifyReply) {
    try {
        if (!(await member(req, res))) return res
        await ensureSchema()
        const { bucket: rawBucket, id } = req.params as { bucket: string; id: string }
        if (!isBucket(rawBucket) || !/^[0-9a-f-]{36}$/i.test(id)) return res.status(404).send()
        const result = await queryOnce(
            `SELECT mime_type, audio_data FROM ${tables[rawBucket]} WHERE id = $1`,
            [id],
        )
        if (!result.rows[0]) return res.status(404).send()
        return res
            .header('Content-Type', result.rows[0].mime_type)
            .header('Cache-Control', 'private, no-store')
            .header('X-Content-Type-Options', 'nosniff')
            .send(result.rows[0].audio_data)
    } catch (error) {
        req.log.error(error)
        return res.status(500).send()
    }
}
