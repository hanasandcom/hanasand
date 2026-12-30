// Stamp the cohort once. Restarting or rolling out another version must never reset the allowance.
export const freeUsageSchema = `
CREATE TABLE IF NOT EXISTS billing_free_launch (
    singleton boolean PRIMARY KEY CHECK(singleton), launched_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO billing_free_launch(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE OR REPLACE VIEW billing_free_compute AS
SELECT u.id::text AS user_id, u.created_at, 3 AS allowance
FROM users u WHERE u.account_type='user';
CREATE OR REPLACE VIEW billing_free_accounts AS
SELECT u.user_id, date_trunc('month',now(),'UTC') AS starts,
    (date_trunc('month',now() AT TIME ZONE 'UTC')+interval '1 month') AT TIME ZONE 'UTC' AS ends,
    jsonb_build_object('free',true,'seats',1,'compute',u.allowance,
        'browser',3,'checks',0,'logs',1,'scanner',0) AS quotas
FROM billing_free_compute u CROSS JOIN billing_free_launch launch
WHERE u.created_at>=launch.launched_at
AND NOT EXISTS (
    SELECT 1 FROM billing_entitlements e JOIN billing_subscriptions s
        ON s.user_id=e.user_id AND s.plan_id=e.plan_id AND s.stripe_subscription_id=e.quotas->>'subscriptionId'
    WHERE e.user_id=u.user_id AND e.plan_id='workspace-package' AND e.active AND s.status='active'
        AND now()>=s.current_period_start AND now()<s.current_period_end
);
`
