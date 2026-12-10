import { queryOnce } from '#db'
import { seedDecorations } from './decorationSeed.ts'
import { seedDispatchPost } from './dispatchPostSeed.ts'

export default async function ensureStudioSchema() {
    await queryOnce(`CREATE TABLE IF NOT EXISTS studio (
        id SMALLINT PRIMARY KEY,
        title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 500),
        content TEXT NOT NULL DEFAULT '' CHECK (length(content) <= 1000000),
        revision BIGINT NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`)
    await queryOnce('ALTER TABLE studio DROP CONSTRAINT IF EXISTS studio_id_check')
    await queryOnce(
        'INSERT INTO studio (id, title, content) VALUES (1, $1, $2) ON CONFLICT (id) DO NOTHING',
        ['Studio', ''],
    )
    await queryOnce(
        'INSERT INTO studio (id, title, content) VALUES (5, $1, $2) ON CONFLICT (id) DO NOTHING',
        ['Characters', ''],
    )
    await queryOnce(`CREATE TABLE IF NOT EXISTS markdown_images (
        id UUID PRIMARY KEY,
        media_type TEXT NOT NULL CHECK (media_type IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
        data BYTEA NOT NULL CHECK (octet_length(data) <= 5242880),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`)
    await queryOnce(
        'ALTER TABLE markdown_images ADD COLUMN IF NOT EXISTS studio_public BOOLEAN NOT NULL DEFAULT FALSE',
    )
    await queryOnce(`CREATE TABLE IF NOT EXISTS studio_buildings (
        id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
        data JSONB NOT NULL CHECK (jsonb_typeof(data) = 'object'),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`)
    await queryOnce(`CREATE TABLE IF NOT EXISTS studio_building_assets (
        id UUID PRIMARY KEY,
        media_type TEXT NOT NULL CHECK (media_type IN ('image/png', 'image/jpeg', 'image/webp', 'model/gltf-binary', 'application/json')),
        data BYTEA NOT NULL CHECK (octet_length(data) BETWEEN 1 AND 52428800),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`)
    const audioTable = (name: string) =>
        queryOnce(`CREATE TABLE IF NOT EXISTS ${name} (
        id UUID PRIMARY KEY,
        task_id TEXT UNIQUE,
        title TEXT NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 240),
        prompt TEXT NOT NULL DEFAULT '' CHECK (length(prompt) <= 4000),
        lyrics TEXT NOT NULL DEFAULT '' CHECK (length(lyrics) <= 12000),
        mime_type TEXT NOT NULL CHECK (mime_type IN ('audio/mpeg', 'audio/wav', 'audio/flac', 'audio/ogg', 'audio/mp4')),
        audio_data BYTEA NOT NULL CHECK (octet_length(audio_data) BETWEEN 1 AND 52428800),
        duration_seconds REAL,
        parameters JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(parameters) = 'object'),
        categories JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(categories) = 'array'),
        archived_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`)
    await audioTable('studio_music_drafts')
    await audioTable('studio_music')
    await audioTable('studio_sound_effects')
    for (const table of ['studio_music_drafts', 'studio_music', 'studio_sound_effects'])
        await queryOnce(
            `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS categories JSONB NOT NULL DEFAULT '[]'::jsonb`,
        )
    await queryOnce(`CREATE TABLE IF NOT EXISTS studio_music_categories (
        user_id TEXT NOT NULL, label TEXT NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 40),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY (user_id, label)
    )`)
    await queryOnce(
        'CREATE UNIQUE INDEX IF NOT EXISTS studio_music_categories_unique_label ON studio_music_categories (user_id, lower(label))',
    )
    await queryOnce(
        'CREATE INDEX IF NOT EXISTS studio_music_drafts_recent ON studio_music_drafts (created_at DESC) WHERE archived_at IS NULL',
    )
    await queryOnce(
        'CREATE INDEX IF NOT EXISTS studio_music_recent ON studio_music (created_at DESC) WHERE archived_at IS NULL',
    )
    await queryOnce(
        'CREATE INDEX IF NOT EXISTS studio_sound_effects_recent ON studio_sound_effects (created_at DESC) WHERE archived_at IS NULL',
    )
    await seedDispatchPost()
    await seedDecorations()
}
