'use client'

import Link from 'next/link'
import { useState } from 'react'
import { CreditCard, LoaderCircle } from 'lucide-react'

type PaymentProps = { id?: string, label: string, busy: boolean, disabled?: boolean, onClick: () => void }

export function PaymentButton({ id, label, busy, disabled, onClick }: PaymentProps) {
    return (
        <button id={id} type='button' aria-label={label} title={label} aria-busy={busy} disabled={busy || disabled} onClick={onClick}
            className='grid size-11 place-items-center rounded-full text-ui-text transition-colors hover:bg-ui-raised hover:text-ui-danger disabled:opacity-50'>
            {busy ? <LoaderCircle size={18} className='animate-spin' aria-hidden /> : <CreditCard size={20} strokeWidth={1.6} aria-hidden />}
        </button>
    )
}

export function CheckoutNotice({ message }: { message: string }) {
    if (!message) return null
    return <p className='w-full text-sm text-ui-danger' role='alert'>
        {message} <Link className='underline' href='/subscription#spending-limit'>Review spending limit</Link>
    </p>
}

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
            if (response.status === 422) {
                setError('The price may exceed your monthly limit after pending checkouts.')
                setBusy(false)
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
            <PaymentButton id={plan} label={'Checkout · ' + (plan === 'monitoring' ? 'Dark Web Monitoring' : 'Threat Intelligence')} busy={busy} onClick={checkout} />
            <CheckoutNotice message={error} />
        </>
    )
}
