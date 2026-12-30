'use client'

import { useState } from 'react'

export default function FirstRefund() {
    const [offer, setOffer] = useState<{ confirmation: string, amount: number }>()
    const [busy, pending] = useState(false)
    const [message, report] = useState('')
    async function check() {
        if (busy) return
        pending(true)
        try {
            const response = await fetch('/api/billing/refund', {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ confirmation: offer?.confirmation }),
            })
            const result = await response.json()
            if (!response.ok) throw new Error()
            if (result.refunded) report(result.closed ? 'Refund submitted to your original payment method. Your plan has ended.'
                : 'Refund submitted. We’re finishing cancellation. Check Stripe for status.')
            else if (result.eligible && result.confirmation && !offer) setOffer(result)
            else report('We couldn’t verify automatic eligibility. You can still request a manual review below.')
        } catch {
            report('We couldn’t confirm the payment status. Check Stripe before requesting a manual review.')
        } finally { pending(false) }
    }
    return <section className='my-4 space-y-3 border-b border-ui-border pb-4'>
        <p>Unused accounts can get their first workspace payment back within 7 days.</p>
        {message ? <p role='status'>{message}</p> : <>
            {offer && <p>Confirming ends your subscription immediately and returns the full payment to your original payment method.</p>}
            <button type='button' disabled={busy} onClick={check} className='rounded-lg bg-ui-text px-3 py-2 text-ui-canvas'>
                {busy ? 'Please wait…' : offer ? 'End subscription and refund '+(offer.amount/100).toFixed(2)+' kr' : 'Check eligibility'}
            </button>
            {offer && <button type='button' disabled={busy} className='ml-4' onClick={()=>setOffer(undefined)}>Keep plan</button>}
        </>}
    </section>
}
