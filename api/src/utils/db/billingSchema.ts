import run from '#db'

export default async function ensureBillingSchema() {
    await run(`CREATE TABLE IF NOT EXISTS billing_refund_closures (
        subscription_id text PRIMARY KEY, refund_id text UNIQUE NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz
    )`)
    await run(`CREATE TABLE IF NOT EXISTS billing_alert_preferences (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        threshold SMALLINT NOT NULL CHECK (threshold IN (0,50,75,80,90,95,100))
    )`)
    await run(`CREATE TABLE IF NOT EXISTS billing_alerts (
        id BIGSERIAL PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        metric TEXT NOT NULL, period_start TIMESTAMPTZ NOT NULL,
        threshold SMALLINT NOT NULL, used BIGINT NOT NULL, allowance BIGINT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, metric, period_start, threshold)
    )`)
    await run('CREATE INDEX IF NOT EXISTS billing_alerts_recent ON billing_alerts(user_id,created_at DESC)')
    await run('CREATE INDEX IF NOT EXISTS billing_alerts_expiry ON billing_alerts(created_at)')
    await run(`CREATE TABLE IF NOT EXISTS billing_checkout_holds (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        checkout_key TEXT NOT NULL, amount_nok INTEGER NOT NULL CHECK (amount_nok>0),
        expires_at TIMESTAMPTZ NOT NULL, PRIMARY KEY(user_id,checkout_key)
    )`)
    await run(`CREATE TABLE IF NOT EXISTS billing_checkout_limits (
        user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        limit_nok INTEGER NOT NULL CHECK (limit_nok BETWEEN 0 AND 999999)
    )`)
    await run(`
            CREATE TABLE IF NOT EXISTS billing_customers (
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                stripe_customer_id TEXT NOT NULL UNIQUE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `)
    await run(`
            CREATE TABLE IF NOT EXISTS billing_subscriptions (
                id BIGSERIAL PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                stripe_customer_id TEXT NOT NULL,
                stripe_subscription_id TEXT NOT NULL UNIQUE,
                plan_id TEXT NOT NULL,
                status TEXT NOT NULL,
                current_period_start TIMESTAMPTZ,
                current_period_end TIMESTAMPTZ,
                cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `)
    await run('ALTER TABLE billing_subscriptions ADD COLUMN IF NOT EXISTS renewal_grace boolean NOT NULL DEFAULT false')
    await run('CREATE INDEX IF NOT EXISTS idx_billing_subscriptions_user_status ON billing_subscriptions(user_id, status, updated_at DESC)')
    await run('CREATE INDEX IF NOT EXISTS idx_billing_subscriptions_customer ON billing_subscriptions(stripe_customer_id, updated_at DESC)')
    await run(`
            CREATE TABLE IF NOT EXISTS billing_entitlements (
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                plan_id TEXT NOT NULL,
                active BOOLEAN NOT NULL DEFAULT TRUE,
                quotas JSONB NOT NULL DEFAULT '{}'::jsonb,
                features JSONB NOT NULL DEFAULT '[]'::jsonb,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (user_id, plan_id)
            )
        `)
    await run('CREATE INDEX IF NOT EXISTS idx_billing_entitlements_user_active ON billing_entitlements(user_id, active, updated_at DESC)')
    await run(`
            CREATE TABLE IF NOT EXISTS billing_usage (
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                quota_key TEXT NOT NULL,
                period_start TIMESTAMPTZ,
                used INTEGER NOT NULL DEFAULT 0 CHECK (used >= 0),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                PRIMARY KEY (user_id, quota_key, period_start)
            )
        `)
    await run('CREATE INDEX IF NOT EXISTS idx_billing_usage_user_key_period ON billing_usage(user_id, quota_key, period_start DESC)')
    await run(`
            CREATE TABLE IF NOT EXISTS stripe_webhook_events (
                event_id TEXT PRIMARY KEY,
                event_type TEXT NOT NULL,
                payload JSONB NOT NULL,
                received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            )
        `)
}
