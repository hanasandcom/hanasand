export const unusedAccountSql = `
    SELECT s.stripe_subscription_id AS id,s.stripe_customer_id AS customer,s.current_period_start AS started
    FROM billing_subscriptions s JOIN billing_entitlements e ON e.user_id=s.user_id AND e.plan_id=s.plan_id
        AND e.quotas->>'subscriptionId'=s.stripe_subscription_id
    WHERE s.user_id=$1 AND s.plan_id='workspace-package' AND s.status='active' AND e.active
        AND s.current_period_end>now() AND jsonb_array_length(coalesce(e.quotas->'members','[]'))=0
        AND NOT EXISTS (SELECT 1 FROM billing_subscriptions other WHERE other.user_id=$1
            AND other.plan_id<>'workspace-package-test' AND other.stripe_subscription_id<>s.stripe_subscription_id)
        AND NOT EXISTS (SELECT 1 FROM container_subscriptions WHERE user_id=$1)
        AND NOT EXISTS (SELECT 1 FROM billing_usage WHERE user_id=$1 AND used>0)
        AND NOT EXISTS (SELECT 1 FROM billing_daily_usage WHERE user_id=$1 AND amount>0)
        AND NOT EXISTS (SELECT 1 FROM ai_usage_events WHERE owner_id=$1 AND kind='ai_run_completed')
        AND NOT EXISTS (SELECT 1 FROM vms WHERE owner=$1 OR created_by=$1)
        AND NOT EXISTS (SELECT 1 FROM browser_runs WHERE owner_id=$1)
        AND NOT EXISTS (SELECT 1 FROM load_tests WHERE owner_id=$1)
        AND NOT EXISTS (SELECT 1 FROM organization_watchlist_items w JOIN organizations o ON w.organization_id=o.id
            WHERE o.created_by=$1)
        AND (SELECT count(*) FROM billing_remote_usage r WHERE r.user_id=$1 AND r.period_start=s.current_period_start
            AND r.updated_at>now()-interval '3 minutes' AND r.used=0 AND r.metric IN ('logs','monitoredTargets'))=2
`

type Payment = { status: string, amount_paid: number, payment: { payment_intent?: string } }
export type Invoice = {
    id: string, status: string, billing_reason: string, customer: string, amount_paid: number, currency: string,
    status_transitions: { paid_at: number }, payments: { has_more: boolean, data: Payment[] },
    parent?: { subscription_details?: { subscription?: string } }, subscription?: string
}
export function firstPayment(invoice: Invoice, id: string, customer: string, now = Date.now()/1000) {
    const paid = invoice.status_transitions?.paid_at
    const payment = invoice.payments?.data?.[0]
    if (!Number.isSafeInteger(paid) || paid > now || now >= paid + 7 * 86400
        || invoice.customer !== customer || invoice.billing_reason !== 'subscription_create'
        || (invoice.parent?.subscription_details?.subscription ?? invoice.subscription) !== id
        || invoice.currency !== 'nok' || invoice.status !== 'paid' || !Number.isSafeInteger(invoice.amount_paid)
        || invoice.amount_paid <= 0 || !payment || invoice.payments.has_more || invoice.payments.data.length !== 1
        || payment.status !== 'paid' || payment.amount_paid !== invoice.amount_paid || !payment.payment?.payment_intent) return null
    return { intent: payment.payment.payment_intent, amount: invoice.amount_paid }
}
