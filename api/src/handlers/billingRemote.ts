import { retryRefundClosures } from './refundPackage.ts'
import { deliverBillingAlerts } from './billingAlerts.ts'
import { createHash } from 'node:crypto'
import run, { withDatabaseAdvisoryLock } from '#db'

type Contract = { user_id: string, orgs: string[], starts: Date, ends: Date, quotas: { logs: number, scanner: number } }
type Report = { account: string, used: number | string, days?: Record<string, number> }

async function exchange(metric: 'logs' | 'monitoredTargets', plans: Contract[]) {
    const logs = metric === 'logs'
    const url = logs ? process.env.LOGS_SERVICE_URL : process.env.HANASAND_SCANNER_URL
    const token = logs ? process.env.LOGS_SERVICE_SYNC_TOKEN : process.env.HANASAND_SCANNER_SERVICE_TOKEN
    if (!url || !token) return
    const owners = new Map<string, Contract>()
    const contracts = plans.map(plan => {
        const account = createHash('sha256').update(metric + ':' + plan.user_id).digest('hex')
        owners.set(account, plan)
        return { account, orgs: plan.orgs, starts: plan.starts, ends: plan.ends,
            allowance: logs ? plan.quotas.logs * 1_000_000_000 : plan.quotas.scanner }
    })
    const response = await fetch(url.replace(/\/$/, '') + (logs ? '/api/organizations/sync' : '/billing/targets'), {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { ...(logs ? { 'x-hanasand-sync': 'billing-volume' } : {}), 'content-type': 'application/json', [logs ? 'authorization' : 'x-hanasand-service-token']: logs ? 'Bearer ' + token : token },
        body: JSON.stringify({ contracts }),
    })
    if (!response.ok) throw new Error('Billing sync HTTP ' + response.status)
    const { usage } = await response.json() as { usage: Report[] }
    for (const report of usage) {
        const plan = owners.get(report.account)
        if (!plan || !Number.isSafeInteger(Number(report.used)) || Number(report.used)<0) continue
        await run(`INSERT INTO billing_remote_usage(user_id,metric,period_start,used,days)
            VALUES($1,$2,$3,$4,$5::jsonb) ON CONFLICT(user_id,metric) DO UPDATE SET period_start=excluded.period_start,
            used=excluded.used,days=excluded.days,updated_at=now()`,
        [plan.user_id, metric, plan.starts, Number(report.used), JSON.stringify(report.days || {})])
    }
}

export function startContractSync() {
    let busy = false
    async function tick() {
        if (busy) return
        busy = true
        try {
            await withDatabaseAdvisoryLock('billing-contract-sync', async query => {
                await query(`WITH expired AS (
                    UPDATE billing_subscriptions SET status='past_due',renewal_grace=false,updated_at=now()
                    WHERE renewal_grace AND current_period_end<=now() RETURNING user_id,stripe_subscription_id
                ) UPDATE billing_entitlements e SET active=false,updated_at=now()
                    FROM expired x WHERE e.user_id=x.user_id AND e.quotas->>'subscriptionId'=x.stripe_subscription_id`)
                try { await retryRefundClosures() }
                catch { console.warn('Refund closure retry pending') }
                try { await deliverBillingAlerts(query) }
                catch { console.warn('Billing alert delivery unavailable') }
                const plans = await query(`SELECT e.user_id,e.quotas,s.current_period_start starts,s.current_period_end ends
                    FROM billing_entitlements e JOIN billing_subscriptions s ON s.user_id=e.user_id AND s.plan_id=e.plan_id
                    AND s.stripe_subscription_id=e.quotas->>'subscriptionId'
                    WHERE e.active AND e.plan_id='workspace-package' AND s.status='active'
                    AND now()>=s.current_period_start AND now()<s.current_period_end`)
                const orgs = plans.rowCount ? (await run(`SELECT created_by,array_agg(id::text) ids FROM organizations
                    WHERE created_by=ANY($1::text[]) AND status='active' GROUP BY created_by`, [plans.rows.map(row => row.user_id)])).rows : []
                const byOwner = new Map(orgs.map(row => [row.created_by, row.ids]))
                const contracts = plans.rows.map(plan => ({ ...plan, orgs: byOwner.get(plan.user_id) || [] })) as Contract[]
                for (const key of ['logs','monitoredTargets'] as const) {
                    try {
                        if (key === 'logs') {
                            const free = await query(`SELECT f.user_id,f.quotas,f.starts,f.ends,array_agg(o.id::text) orgs
                                FROM billing_free_accounts f JOIN organizations o ON o.created_by=f.user_id AND o.status='active'
                                GROUP BY f.user_id,f.quotas,f.starts,f.ends`)
                            await exchange(key, contracts.concat(free.rows as Contract[]))
                        } else await exchange(key, contracts)
                    }
                    catch { console.warn('Usage sync unavailable', key) }
                }
            })
        } catch { console.warn('Package service sync unavailable') } finally { busy = false }
    }
    void tick()
    const timer = setInterval(() => void tick(), 60000)
    return () => clearInterval(timer)
}
