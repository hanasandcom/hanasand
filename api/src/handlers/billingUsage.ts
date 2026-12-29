import run from '#db'

export async function accountUsage(user: string) {
    const [plan, counts, history, remote, watches, compute, activity] = await Promise.all([
        run(`SELECT e.quotas,s.current_period_end FROM billing_entitlements e JOIN billing_subscriptions s
            ON s.user_id=e.user_id AND s.plan_id=e.plan_id AND s.stripe_subscription_id=e.quotas->>'subscriptionId'
            WHERE e.user_id=$1 AND e.active AND e.plan_id='workspace-package' AND s.status='active'
            AND now()>=s.current_period_start AND now()<s.current_period_end`, [user]),
        run(`SELECT u.quota_key,u.used FROM billing_usage u JOIN billing_subscriptions s
            ON s.user_id=u.user_id AND s.current_period_start=u.period_start
            WHERE u.user_id=$1 AND s.plan_id='workspace-package' AND s.status='active' AND now()<s.current_period_end`, [user]),
        run(`SELECT day::text,quota_key AS key,amount FROM billing_daily_usage WHERE user_id=$1
            AND day>=(now() AT TIME ZONE 'UTC')::date-29 ORDER BY day`, [user]),
        run(`SELECT r.metric,r.used,r.days,r.updated_at FROM billing_remote_usage r JOIN billing_subscriptions s
            ON s.user_id=r.user_id AND s.current_period_start=r.period_start
            WHERE r.user_id=$1 AND s.plan_id='workspace-package' AND s.status='active' AND now()<s.current_period_end`, [user]),
        run(`SELECT count(*)::int AS used FROM organization_watchlist_items WHERE archived_at IS NULL AND status<>'archived'
            AND organization_id IN (SELECT organization_id FROM organization_members WHERE user_id=$1 AND status='active')`, [user]),
        run('SELECT count(*)::int AS used FROM vms WHERE owner=$1 AND deleted_at IS NULL', [user]),
        run(`SELECT (created_at AT TIME ZONE 'UTC')::date::text AS day, key, count(*) AS amount
            FROM (
                SELECT created_at,'aiRuns' AS key FROM ai_usage_events WHERE owner_id=$1 AND kind='ai_run_completed'
                UNION ALL SELECT created_at,'browserRuns' FROM browser_runs WHERE owner_id=$1
                UNION ALL SELECT created_at,'newTests' FROM load_tests WHERE owner_id=$1
            ) activity WHERE created_at >= now()-interval '30 days' GROUP BY 1,2`, [user]),
    ])
    const contract = plan.rows[0]
    const q = contract?.quotas
    const rows = [...history.rows, ...activity.rows].map(row => ({ key: String(row.key), day: String(row.day), amount: Number(row.amount) }))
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
            resetsAt: monthly ? contract?.current_period_end || null : null }
    }
    const spent = (key: string) => Number(counts.rows.find(row => row.quota_key === key)?.used ?? 0)
    const meters = [meter('compute', q?.compute ?? null, compute.rows[0].used)]
    if (q) meters.push(
        meter('seats', q.seats, 1 + (q.members?.length || 0)),
        meter('aiTokens', q.aiTokens, spent('aiTokens'), true),
        meter('browser', q.browser, spent('browser'), true),
        meter('checks', q.checks, spent('checks'), true),
        meter('logBytes', q.logs * 1_000_000_000, reading('logs'), true),
        meter('monitoredTargets', q.scanner, reading('monitoredTargets')),
    )
    return { meters, watches: Number(watches.rows[0].used), history: rows.sort((a,b) => a.day.localeCompare(b.day)) }
}
