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
    await queryOnce('INSERT INTO studio (id, title, content) VALUES (1, $1, $2) ON CONFLICT (id) DO NOTHING', ['Studio', ''])
    await queryOnce('INSERT INTO studio (id, title, content) VALUES (5, $1, $2) ON CONFLICT (id) DO NOTHING', ['Characters', ''])
    await queryOnce(`CREATE TABLE IF NOT EXISTS markdown_images (
        id UUID PRIMARY KEY,
        media_type TEXT NOT NULL CHECK (media_type IN ('image/png', 'image/jpeg', 'image/webp', 'image/gif')),
        data BYTEA NOT NULL CHECK (octet_length(data) <= 5242880),
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`)
    await queryOnce('ALTER TABLE markdown_images ADD COLUMN IF NOT EXISTS studio_public BOOLEAN NOT NULL DEFAULT FALSE')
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
    await seedDispatchPost()
    await seedDecorations()
}
