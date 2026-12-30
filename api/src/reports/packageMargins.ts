// Operator-only scenario report. No customer names, email addresses or payment identifiers.
type Inputs = {
    instanceMonth?: number
    millionTokens?: number
    paymentPercent?: number
    paymentFixed?: number
    otherMonthly?: number
}
type Account = {
    account: string, tier: string, monthly: number, cancelling: boolean, instances: number,
    tokens: number, runs: number, daysElapsed: number, daysTotal: number
}

export function marginReport(rows: Account[], costs: Inputs) {
    const keys = ['instanceMonth', 'millionTokens', 'paymentPercent', 'paymentFixed', 'otherMonthly'] as const
    for (const key of keys) {
        const n = costs[key]
        if (n !== undefined && (!Number.isFinite(n) || n < 0 || (key === 'paymentPercent' && n > 100)))
            throw new Error('Invalid cost assumption ' + key)
    }
    const missing = keys.filter(key => costs[key] === undefined)
    const accounts = rows.map(row => {
        const compute = costs.instanceMonth == null ? null : row.instances * costs.instanceMonth
        const fees = costs.paymentPercent == null || costs.paymentFixed == null ? null :
            row.monthly * costs.paymentPercent / 100 + costs.paymentFixed
        // Avoid extrapolating a just-purchased plan from minutes of activity.
        const ai = costs.millionTokens == null || row.daysElapsed < 1 ? null :
            row.tokens / 1e6 * costs.millionTokens * row.daysTotal / row.daysElapsed
        const margin = compute == null || ai == null || fees == null || costs.otherMonthly == null ? null :
            row.monthly - compute - ai - fees - costs.otherMonthly
        return { ...row, compute, fees, ai, margin }
    })
    function summarize(group: typeof accounts) {
        const monthly = group.reduce((sum, item) => sum + item.monthly, 0)
        const renewing = group.reduce((sum, item) => sum + (item.cancelling ? 0 : item.monthly), 0)
        const margin = group.some(item => item.margin === null) ? null :
            group.reduce((sum, item) => sum + (item.margin ?? 0), 0)
        return { subscribers: group.length, monthly, renewing, withCompletedRuns: group.filter(item => item.runs > 0).length,
            margin, marginPercent: monthly && margin != null ? margin * 100 / monthly : null }
    }
    const tiers = [...new Set(accounts.map(item => item.tier))].map(tier =>
        ({ tier, ...summarize(accounts.filter(item => item.tier === tier)) }))
    return { currency: 'NOK', basis: 'Monthly package list rates and projected costs, excluding tax adjustments and refunds',
        costs, missing, underOneDay: accounts.filter(a => a.daysElapsed < 1).length, total: summarize(accounts), tiers, accounts }
}

export const packageQuery = `
SELECT s.id::text AS account, e.quotas->>'tier' AS tier, (e.quotas->>'monthlyNok')::int AS monthly,
    s.cancel_at_period_end AS cancelling,
    (SELECT count(*)::int FROM vms v WHERE v.owner=s.user_id AND v.deleted_at IS NULL) AS instances,
    coalesce(u.used,0)::float8 AS tokens,
    (SELECT count(*)::int FROM ai_usage_events a WHERE a.owner_id=s.user_id AND a.kind='ai_run_completed'
        AND a.created_at>=s.current_period_start AND a.created_at<=now()) AS runs,
    extract(epoch FROM now()-s.current_period_start)::float8/86400 AS "daysElapsed",
    extract(epoch FROM s.current_period_end-s.current_period_start)::float8/86400 AS "daysTotal"
FROM billing_subscriptions s JOIN billing_entitlements e
    ON e.user_id=s.user_id AND e.plan_id=s.plan_id AND e.quotas->>'subscriptionId'=s.stripe_subscription_id
LEFT JOIN billing_usage u ON u.user_id=s.user_id AND u.period_start=s.current_period_start AND u.quota_key='aiTokens'
WHERE e.active AND s.status='active' AND s.plan_id='workspace-package'
    AND now()>=s.current_period_start AND now()<s.current_period_end ORDER BY s.id`

if (import.meta.main) {
    const { default: run, closeDatabase } = await import('#db')
    try {
        const inputs = JSON.parse(process.env.PACKAGE_COSTS_NOK || '{}')
        const result = await run(packageQuery)
        console.log(JSON.stringify(marginReport(result.rows, inputs), null, 2))
    } finally {
        await closeDatabase()
    }
}
