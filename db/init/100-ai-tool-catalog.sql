CREATE TABLE IF NOT EXISTS ai_agent_tool_catalog_entries (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
    catalog_scope TEXT NOT NULL CHECK (catalog_scope IN ('common', 'organization', 'user')),
    scope_id TEXT NOT NULL DEFAULT '',
    name TEXT NOT NULL,
    definition JSONB NOT NULL,
    created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    updated_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CHECK ((catalog_scope = 'common' AND scope_id = '') OR (catalog_scope <> 'common' AND scope_id <> ''))
);

CREATE UNIQUE INDEX IF NOT EXISTS ai_agent_tool_catalog_unique_name
    ON ai_agent_tool_catalog_entries (catalog_scope, scope_id, lower(name));

CREATE INDEX IF NOT EXISTS ai_agent_tool_catalog_scope_updated
    ON ai_agent_tool_catalog_entries (catalog_scope, scope_id, updated_at DESC);
