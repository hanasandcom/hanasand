CREATE TABLE IF NOT EXISTS mobile_push_devices (
    device UUID PRIMARY KEY,
    owner_id TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    encrypted_token TEXT NOT NULL,
    enrolled TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires TIMESTAMPTZ NOT NULL DEFAULT now()+interval '30 days',
    next_check TIMESTAMPTZ NOT NULL DEFAULT now(),
    checked_until TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_watch TEXT,
    ticket TEXT,
    ticket_at TIMESTAMPTZ,
    last_status TEXT
);
CREATE INDEX IF NOT EXISTS mobile_push_due ON mobile_push_devices(next_check);
CREATE INDEX IF NOT EXISTS mobile_push_owner ON mobile_push_devices(owner_id);
