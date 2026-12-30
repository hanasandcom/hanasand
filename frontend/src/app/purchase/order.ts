import { commercialAccessPlans } from '@/utils/commercialAccess'

type Checkout = {
    metadata?: { user_id?: string, plan_id?: string }
    mode: string, status: string, payment_status: string, currency: string, amount_total: number,
    subscription: string, livemode: boolean, invoice?: { hosted_invoice_url?: string }
}

export function verifiedOrder(order: Checkout | undefined, id: string) {
    const plan = order?.metadata?.plan_id
    if (!plan || (plan !== 'workspace-package' && !commercialAccessPlans.some(item => item.id === plan))) return
    if (order?.metadata?.user_id !== id || order.mode !== 'subscription' || order.status !== 'complete'
        || order.payment_status !== 'paid' || order.currency !== 'nok' || !order.subscription
        || !Number.isSafeInteger(order.amount_total) || order.amount_total <= 0) return
    const url = order.invoice?.hosted_invoice_url
    return { amount: order.amount_total / 100, plan, subscription: order.subscription, live: order.livemode,
        invoice: url?.startsWith('https://invoice.stripe.com/') ? url : undefined }
}
