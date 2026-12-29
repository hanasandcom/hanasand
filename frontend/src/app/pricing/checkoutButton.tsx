'use client'

import { useState } from 'react'

export default function CheckoutButton({ plan }: { plan: string }) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    async function checkout() {
        setBusy(true)
        setError('')
        try {
            const response = await fetch('/api/billing/checkout?plan=' + encodeURIComponent(plan) + '&format=json', { cache: 'no-store' })
            if (response.status === 401) {
                window.location.assign('/login?path=' + encodeURIComponent('/pricing#' + plan))
                return
            }
            if (response.status === 409) {
                window.location.assign('/subscription')
                return
            }
            if (!response.ok) throw new Error()
            const { url } = await response.json()
            if (new URL(url).origin !== 'https://checkout.stripe.com') throw new Error()
            window.location.assign(url)
        } catch {
            setBusy(false)
            setError('Checkout is unavailable. Try again or request a quote above.')
        }
    }
    return (
        <>
            <button id={plan} type='button' disabled={busy} onClick={checkout}
                className='min-h-11 rounded-lg border border-ui-border px-4 text-sm font-medium hover:bg-ui-raised'>
                {busy ? 'Opening…' : 'Checkout'}
            </button>
            {error && <p className='w-full text-sm text-ui-danger' role='alert'>{error}</p>}
        </>
    )
}
