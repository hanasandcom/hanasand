import run from '#db'

const hourBucket = (column: string) => `CASE WHEN ${column} >= date_trunc('hour',now(),'UTC') - interval '23 hours'
    THEN to_char(${column} AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:00:00"Z"') END`

export async function accountUsage(user: string) {
    const [plan, counts, history, remote, watches, compute, activity, runs, messages] = await Promise.all([
        run(`SELECT e.quotas,s.current_period_start,s.current_period_end FROM billing_entitlements e JOIN billing_subscriptions s
            ON s.user_id=e.user_id AND s.plan_id=e.plan_id AND s.stripe_subscription_id=e.quotas->>'subscriptionId'
            WHERE e.user_id=$1 AND e.active AND e.plan_id='workspace-package' AND s.status='active'
            AND now()>=s.current_period_start AND now()<s.current_period_end
            UNION ALL SELECT quotas,starts,ends FROM billing_free_accounts WHERE user_id=$1`, [user]),
        run(`SELECT u.quota_key,u.used FROM billing_usage u JOIN billing_subscriptions s
            ON s.user_id=u.user_id AND s.current_period_start=u.period_start
            WHERE u.user_id=$1 AND s.plan_id='workspace-package' AND s.status='active' AND now()<s.current_period_end
            UNION ALL SELECT u.quota_key,u.used FROM billing_usage u JOIN billing_free_accounts f
                ON f.user_id=u.user_id AND u.period_start=f.starts WHERE f.user_id=$1`, [user]),
        run(`SELECT day::text,quota_key AS key,amount FROM billing_daily_usage WHERE user_id=$1
            AND day>=(now() AT TIME ZONE 'UTC')::date-29 ORDER BY day`, [user]),
        run(`SELECT r.metric,r.used,r.days,r.updated_at FROM billing_remote_usage r JOIN billing_subscriptions s
            ON s.user_id=r.user_id AND s.current_period_start=r.period_start
            WHERE r.user_id=$1 AND s.plan_id='workspace-package' AND s.status='active' AND now()<s.current_period_end
            UNION ALL SELECT r.metric,r.used,r.days,r.updated_at FROM billing_remote_usage r JOIN billing_free_accounts f
                ON f.user_id=r.user_id AND r.period_start=f.starts WHERE f.user_id=$1`, [user]),
        run(`SELECT count(*)::int AS used FROM organization_watchlist_items WHERE archived_at IS NULL AND status<>'archived'
            AND organization_id IN (SELECT organization_id FROM organization_members WHERE user_id=$1 AND status='active')`, [user]),
        run(`SELECT count(*)::int AS used, (SELECT allowance FROM billing_free_compute WHERE user_id=$1) AS free_limit
            FROM vms WHERE owner=$1 AND deleted_at IS NULL`, [user]),
        run(`SELECT (created_at AT TIME ZONE 'UTC')::date::text AS day, key, ${hourBucket('created_at')} AS bucket, grouping(${hourBucket('created_at')}) AS daily, count(*) AS amount
            FROM (
                SELECT created_at,'aiRuns' AS key FROM ai_usage_events WHERE owner_id=$1 AND kind='ai_run_completed'
                UNION ALL SELECT created_at,'browserRuns' FROM browser_runs WHERE owner_id=$1
                UNION ALL SELECT created_at,'newTests' FROM load_tests WHERE owner_id=$1
            ) activity WHERE created_at >= now()-interval '30 days' GROUP BY GROUPING SETS ((1,2),(1,2,3))`, [user]),
        run(`SELECT (e.created_at AT TIME ZONE 'UTC')::date::text AS day, ${hourBucket('e.created_at')} AS hour,
            coalesce(nullif(e.metadata->>'model',''),'Other') AS model,
            left(coalesce(c.title,'Untitled'),80) AS title,c.id AS chat,
            coalesce(e.metadata->>'platform','Unknown') AS platform,
            CASE WHEN e.actor_id=$1 THEN 'You' ELSE coalesce(u.username,'Unattributed') END AS member,
            coalesce(r.full_name,CASE WHEN w.id IS NOT NULL THEN left(w.kind,16)||' · '||left(w.id,12) END,'No project') AS project,
            count(*)::int AS runs,sum(e.estimated_cost_nok)::float8 AS cost,
            sum(coalesce((e.metadata->>'promptTokens')::numeric,0)+coalesce((e.metadata->>'contextTokens')::numeric,0))::float8 AS input,
            sum((e.metadata->>'generatedTokens')::numeric)::float8 AS output,
            sum((e.metadata->>'toolCalls')::numeric)::float8 AS tools
            FROM ai_usage_events e LEFT JOIN ai_conversations c ON c.id=coalesce(e.conversation_id,e.metadata->>'chatId') AND c.owner_id=e.owner_id
            LEFT JOIN users u ON u.id=e.actor_id
            CROSS JOIN LATERAL (SELECT coalesce(e.repository_id,e.workspace_id,c.workspace_id) AS id,
                CASE WHEN e.repository_id IS NOT NULL THEN 'repo' ELSE coalesce(e.workspace_kind,c.workspace_kind,'workspace') END AS kind) w
            LEFT JOIN ai_imported_repositories r ON w.kind='repo' AND r.id=w.id AND r.owner_id=e.owner_id
            WHERE e.owner_id=$1 AND e.kind='ai_run_completed' AND e.created_at>=now()-interval '30 days'
            GROUP BY 1,2,3,4,5,6,7,8`, [user]),
        run(`SELECT (m.created_at AT TIME ZONE 'UTC')::date::text AS day, ${hourBucket('m.created_at')} AS hour,
            coalesce(nullif(m.model_name,''),'Other') AS model,coalesce(m.metadata->>'usagePlatform','Unknown') AS platform,count(*)::int AS messages
            FROM ai_messages m JOIN ai_conversations c ON c.id=m.conversation_id
            WHERE c.owner_id=$1 AND m.role='assistant' AND m.created_at>=now()-interval '30 days'
            AND NOT m.pending GROUP BY 1,2,3,4`, [user]),
    ])
    const contract = plan.rows[0]
    const q = contract?.quotas
    const rows = [...history.rows, ...activity.rows.filter(r=>Number(r.daily)===1)].map(row => ({ key: String(row.key), day: String(row.day), amount: Number(row.amount) }))
    const volumes = remote.rows.find(row => row.metric === 'logs')
    if (q && volumes) {
        for (const [day, bytes] of Object.entries(volumes.days)) rows.push({ day, key: 'logBytes', amount: Number(bytes) })
    }
    function reading(key: string) {
        const value = remote.rows.find(row => row.metric === key)
        if (!value || Date.now() - new Date(value.updated_at).getTime() > 180000) return null
        return Number(value.used)
    }
    function meter(key: string, limit: number | null, used: number | null, monthly = false) {
        return { key, limit, used, remaining: limit === null || used === null ? null : Math.max(0,limit-used),
            startsAt: monthly ? contract?.current_period_start || null : null,
            resetsAt: monthly ? contract?.current_period_end || null : null }
    }
    const spent = (key: string) => Number(counts.rows.find(row => row.quota_key === key)?.used ?? 0)
    const meters = [meter('compute', q?.compute ?? compute.rows[0].free_limit ?? null, compute.rows[0].used)]
    if (q?.free) meters.push(meter('browser', q.browser, spent('browser'), true),
        meter('logBytes', q.logs * 1_000_000_000, reading('logs'), true))
    else if (q) meters.push(
        meter('seats', q.seats, 1 + (q.members?.length || 0)),
        meter('aiTokens', q.aiTokens, spent('aiTokens'), true),
        meter('browser', q.browser, spent('browser'), true),
        meter('checks', q.checks, spent('checks'), true),
        meter('logBytes', q.logs * 1_000_000_000, reading('logs'), true),
        meter('monitoredTargets', q.scanner, reading('monitoredTargets')),
    )
    const hourly = activity.rows.filter(r=>r.bucket).map(r=>({day:r.bucket,key:r.key,amount:Number(r.amount)}))
    return { hourly, runs: runs.rows, messages: messages.rows, meters, watches: Number(watches.rows[0].used), history: rows.sort((a,b) => a.day.localeCompare(b.day)) }
}
