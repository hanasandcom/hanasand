// Package updates overwrite prior entitlements. Never apply today's rate to past months.
const subscriptions = `
    SELECT s.user_id, s.created_at, s.updated_at, CASE WHEN s.renewal_grace THEN 'past_due' ELSE s.status END AS status,
        s.stripe_subscription_id, s.plan_id,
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
    SELECT user_id,created_at,updated_at,status,stripe_subscription_id,'failover','Failover',49 FROM container_subscriptions
        WHERE feature='failover' AND stripe_subscription_id IS NOT NULL
`

export const accountsSql = `
    WITH subscriptions AS (${subscriptions}), plans AS (
        SELECT user_id, string_agg(DISTINCT plan,' + ' ORDER BY plan) AS plan,
            count(*)::int AS subscriptions, count(*) FILTER (WHERE amount IS NULL)::int AS missing,
            jsonb_agg(jsonb_build_object('product',plan_id,'amount',amount)) AS products,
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
    SELECT coalesce(p.products,'[]'::jsonb) AS products,coalesce(u.username,u.id) AS name,coalesce(p.plan,'No subscription') AS plan,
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

// Only aggregate whitelisted Stripe fields. Never send raw events or cancellation comments to the browser.
export const lifecycleSql = `
    WITH subscriptions AS (${subscriptions}), events AS (
        SELECT event_type,payload->'data'->'object' AS obj,to_timestamp((payload->>'created')::bigint) AS occurred
        FROM stripe_webhook_events
        WHERE event_type IN ('invoice.paid','customer.subscription.deleted')
            AND payload->>'livemode'=$2 AND payload->>'created' IS NOT NULL
    ), invoices AS (
        SELECT DISTINCT ON (obj->>'id') s.user_id,
            coalesce(to_timestamp((obj#>>'{status_transitions,paid_at}')::bigint), occurred) AS paid,
            (obj->>'amount_paid')::bigint AS amount, obj->>'currency' AS currency, obj->>'billing_reason' AS reason
        FROM events JOIN subscriptions s ON s.stripe_subscription_id=coalesce(
            obj#>>'{parent,subscription_details,subscription}',obj->>'subscription')
        WHERE event_type='invoice.paid' AND obj->>'id' IS NOT NULL AND (obj->>'amount_paid')::bigint>0
        ORDER BY obj->>'id',occurred DESC
    ), receipts AS (
        SELECT (paid AT TIME ZONE 'UTC')::date AS day, sum(amount)/100.0 AS gross,
            sum(amount) FILTER (WHERE reason='subscription_cycle')/100.0 AS renewal
        FROM invoices WHERE currency='nok' GROUP BY 1
    ), calendar AS (
        SELECT (now() AT TIME ZONE 'UTC')::date - n AS day FROM generate_series(0,29) n
    ), reasons AS (
        SELECT coalesce(nullif(obj#>>'{cancellation_details,feedback}',''),
            nullif(obj#>>'{cancellation_details,reason}',''),'unspecified') AS reason, count(DISTINCT obj->>'id') AS count
        FROM events JOIN subscriptions s ON s.stripe_subscription_id=obj->>'id'
        WHERE event_type='customer.subscription.deleted' AND occurred>=now()-interval '12 months' GROUP BY 1
    ), converted AS (
        SELECT user_id,min(paid) AS first_paid FROM invoices GROUP BY user_id
    ), cohort AS (
        SELECT date_trunc('month',u.created_at AT TIME ZONE 'UTC') AS month,
            count(*) AS registered,count(c.user_id) AS paid,
            count(c.user_id) FILTER (WHERE a.user_id IS NOT NULL) AS retained
        FROM users u LEFT JOIN converted c ON c.user_id=u.id
        LEFT JOIN (SELECT DISTINCT user_id FROM subscriptions WHERE status='active') a ON a.user_id=u.id
        WHERE u.account_type='user' AND u.created_at>=date_trunc('month',now(),'UTC')-interval '11 months'
            AND (u.active OR u.last_login_at IS NOT NULL OR c.user_id IS NOT NULL)
        GROUP BY 1
    )
    SELECT
        (SELECT jsonb_agg(jsonb_build_object('day',day,'gross',coalesce(gross,0),'renewal',coalesce(renewal,0)) ORDER BY day)
            FROM calendar LEFT JOIN receipts USING(day)) AS daily,
        (SELECT jsonb_agg(jsonb_build_object('reason',reason,'count',count) ORDER BY count DESC) FROM reasons) AS reasons,
        (SELECT jsonb_agg(jsonb_build_object('month',to_char(month,'YYYY-MM'),'registered',registered,
            'paid',paid,'retained',retained) ORDER BY month DESC) FROM cohort) AS cohorts
`
