import { expect, test } from 'bun:test'
import { firstPayment, type Invoice } from '../../src/handlers/refundPolicy.ts'

const invoice: Invoice = {
    id: 'invoice', status: 'paid', amount_paid: 4900, currency: 'nok', customer: 'cus', subscription: 'sub',
    status_transitions: { paid_at: 10 }, billing_reason: 'subscription_create',
    payments: { has_more: false, data: [{ payment: { payment_intent: 'pi' }, status: 'paid', amount_paid: 4900 }] },
}

test('only a verified first payment inside the seven-day window', () => {
    const deadline = 10 + 7*86400
    expect(firstPayment(invoice,'sub','cus',deadline-1)).toEqual({ intent: 'pi', amount: 4900 })
    expect(firstPayment(invoice,'sub','cus',deadline)).toBeNull()
    expect(firstPayment(invoice,'sub','cus',9)).toBeNull()
    expect(firstPayment(invoice,'other','cus',11)).toBeNull()
    expect(firstPayment(invoice,'sub','other',11)).toBeNull()
    for (const change of [{billing_reason:'subscription_cycle'}, {status:'unpaid'}, {amount_paid:5000}, {currency:'usd'}])
        expect(firstPayment({...invoice,...change},'sub','cus',11)).toBeNull()
})
