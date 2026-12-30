// Package updates overwrite prior entitlements. Never apply today's rate to past months.
const subscriptions = `
    SELECT s.user_id, s.created_at, s.updated_at, s.status,
        CASE WHEN s.plan_id='threat-intelligence' THEN 'Intelligence'
             WHEN s.plan_id='monitoring' THEN 'Monitoring'
             ELSE coalesce(e.quotas->>'tier',s.plan_id) END AS plan,
        CASE WHEN s.plan_id='threat-intelligence' THEN 199
             WHEN s.plan_id='monitoring' THEN 499
             ELSE (e.quotas->>'monthlyNok')::int END AS amount
    FROM billing_subscriptions s
    LEFT JOIN billing_entitlements e ON e.user_id=s.user_id AND e.plan_id=s.plan_id
        AND e.quotas->>'subscriptionId'=s.stripe_subscription_id
    WHERE s.plan_id<>$1
    UNION ALL
    SELECT user_id,created_at,updated_at,status,'Failover',49 FROM container_subscriptions
        WHERE feature='failover' AND stripe_subscription_id IS NOT NULL
`

export const accountsSql = `
    WITH subscriptions AS (${subscriptions}), plans AS (
        SELECT user_id, string_agg(DISTINCT plan,' + ' ORDER BY plan) AS plan,
            count(*)::int AS subscriptions, count(*) FILTER (WHERE amount IS NULL)::int AS missing,
            sum(amount)::float8 AS revenue
        FROM subscriptions WHERE status='active' GROUP BY user_id
    ), compute AS (
        SELECT owner,count(*)::int AS instances FROM vms WHERE deleted_at IS NULL GROUP BY owner
    ), usage AS (
        SELECT owner_id,sum(coalesce((metadata->>'promptTokens')::numeric,0)
            +coalesce((metadata->>'contextTokens')::numeric,0)
            +coalesce((metadata->>'generatedTokens')::numeric,0))::float8 AS tokens
        FROM ai_usage_events WHERE kind='ai_run_completed' AND created_at>=now()-interval '30 days' GROUP BY owner_id
    )
    SELECT coalesce(u.username,u.id) AS name,coalesce(p.plan,'No subscription') AS plan,
        coalesce(p.revenue,0) AS revenue,coalesce(p.subscriptions,0) AS subscriptions,
        coalesce(p.missing,0) AS missing,coalesce(c.instances,0) AS instances,coalesce(a.tokens,0) AS tokens
    FROM users u LEFT JOIN plans p ON p.user_id=u.id LEFT JOIN compute c ON c.owner=u.id LEFT JOIN usage a ON a.owner_id=u.id
    WHERE p.user_id IS NOT NULL OR c.instances>0 OR a.tokens>0
`

export const growthSql = `
    WITH subscriptions AS (${subscriptions}), months AS (
        SELECT generate_series(date_trunc('month',now() AT TIME ZONE 'UTC')-interval '11 months',
            date_trunc('month',now() AT TIME ZONE 'UTC'),interval '1 month') AS month
    ), signups AS (
        SELECT date_trunc('month',u.created_at AT TIME ZONE 'UTC') AS month,count(*)::int AS signups,
            count(p.user_id)::int AS converted
        FROM users u LEFT JOIN (SELECT DISTINCT user_id FROM subscriptions WHERE status='active') p ON p.user_id=u.id
        WHERE u.account_type='user' AND u.active AND u.created_at >= (SELECT min(month) FROM months) AT TIME ZONE 'UTC'
        GROUP BY 1
    ), events AS (
        SELECT date_trunc('month',created_at AT TIME ZONE 'UTC') AS month,1 AS starts,0 AS churn
        FROM subscriptions WHERE status IN ('active','canceled','past_due','unpaid')
        UNION ALL
        SELECT date_trunc('month',updated_at AT TIME ZONE 'UTC'),0,1 FROM subscriptions WHERE status='canceled'
    )
    SELECT to_char(m.month,'YYYY-MM') AS month,coalesce(s.signups,0) AS signups,coalesce(s.converted,0) AS converted,
        coalesce(sum(e.starts),0)::int AS starts,coalesce(sum(e.churn),0)::int AS churn
    FROM months m LEFT JOIN signups s USING(month) LEFT JOIN events e USING(month)
    GROUP BY m.month,s.signups,s.converted ORDER BY m.month
`
