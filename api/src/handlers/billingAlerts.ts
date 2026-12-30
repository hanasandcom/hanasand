import type { SQLParamType } from '#utils/db/runtimePools.ts'
import run from '#db'
import { excludedPackage, spendingSql } from './billingSpend.ts'

// The existing billing worker serializes this job across instances. Persist
// the first observed crossing and a separate exhaustion alert per cycle.
export const alertSql = `
WITH contracts AS (
    SELECT e.user_id,e.quotas,s.current_period_start AS cycle
    FROM billing_entitlements e JOIN billing_subscriptions s ON s.user_id=e.user_id
        AND s.plan_id=e.plan_id AND s.stripe_subscription_id=e.quotas->>'subscriptionId'
    WHERE e.active AND e.plan_id='workspace-package' AND s.status='active'
        AND now()>=s.current_period_start AND now()<s.current_period_end
), readings AS (
    SELECT c.user_id,u.quota_key AS metric,c.cycle,u.used,(c.quotas->>u.quota_key)::bigint AS allowance
    FROM contracts c JOIN billing_usage u ON u.user_id=c.user_id AND u.period_start=c.cycle
    WHERE u.quota_key IN ('aiTokens','browser','checks')
    UNION ALL
    SELECT c.user_id,'logBytes',c.cycle,r.used,(c.quotas->>'logs')::bigint*1000000000
    FROM contracts c JOIN billing_remote_usage r ON r.user_id=c.user_id AND r.period_start=c.cycle
    WHERE r.metric='logs' AND r.updated_at>=now()-interval '3 minutes'
    UNION ALL
    SELECT u.user_id,u.quota_key,u.period_start,u.used,sum((e.quotas->>'searchesPerDay')::int)
    FROM billing_usage u JOIN billing_entitlements e ON e.user_id=u.user_id AND e.active
    WHERE u.quota_key='searchesPerDay' AND u.period_start=date_trunc('day',now(),'UTC')
    GROUP BY u.user_id,u.quota_key,u.period_start,u.used
    UNION ALL
    SELECT budget.user_id,'monthlyNok',date_trunc('month',now(),'UTC'),
        spend.recurring::bigint+spend.pending,budget.limit_nok
    FROM billing_checkout_limits budget CROSS JOIN LATERAL (${spendingSql(true)}) spend
    WHERE NOT spend.unknown
)
INSERT INTO billing_alerts(user_id,metric,period_start,threshold,used,allowance)
SELECT r.user_id,r.metric,r.cycle,CASE WHEN r.used>=r.allowance THEN 100 ELSE coalesce(p.threshold,80) END,
    r.used,r.allowance
FROM readings r LEFT JOIN billing_alert_preferences p ON p.user_id=r.user_id
WHERE coalesce(p.threshold,80)>0 AND r.allowance>0 AND r.used::numeric*100>=r.allowance::numeric*coalesce(p.threshold,80)
ON CONFLICT DO NOTHING`

type Query = (sql: string, params?: SQLParamType) => Promise<unknown>

export async function deliverBillingAlerts(query: Query) {
    await query(alertSql,[excludedPackage()])
    await query('DELETE FROM billing_alerts WHERE created_at<now()-interval \'35 days\'')
}

export async function readBillingAlerts(user: string) {
    const result = await run(`SELECT coalesce((SELECT threshold FROM billing_alert_preferences WHERE user_id=$1),80) AS threshold,
        coalesce((SELECT json_agg(recent ORDER BY recent.time DESC) FROM (
            SELECT 'billing-'||id AS id,metric AS key,used::float8 AS used,allowance::float8 AS "limit",
                threshold,created_at AS time FROM billing_alerts WHERE user_id=$1
                AND created_at>=now()-interval '30 days' ORDER BY created_at DESC LIMIT 100
        ) recent),'[]') AS alerts`,[user])
    return {alertThreshold:result.rows[0].threshold,billingAlerts:result.rows[0].alerts}
}
