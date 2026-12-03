'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

type State = 'loading' | 'sign-in' | 'created' | 'pending' | 'failed' | 'fulfilled' | 'review' | 'unavailable'
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function OrderStatus({ orderId }: { orderId: string }) {
    const [state, setState] = useState<State>('loading')
    const check = useCallback(async (signal?: AbortSignal) => {
        if (!uuid.test(orderId)) { setState('unavailable'); return }
        setState('loading')
        try {
            const response = await fetch(`/api/game-shop/orders/${orderId}`, { cache: 'no-store', signal })
            const body: unknown = response.ok ? await response.json() : null
            const status = body && typeof body === 'object' ? (body as Record<string, unknown>).status : null
            if (!signal?.aborted) setState(response.status === 401 ? 'sign-in' : status === 'created' || status === 'pending' || status === 'failed' || status === 'fulfilled' || status === 'review' ? status : 'unavailable')
        } catch { if (!signal?.aborted) setState('unavailable') }
    }, [orderId])
    useEffect(() => {
        const controller = new AbortController()
        void check(controller.signal)
        return () => controller.abort()
    }, [check])
    return <div className='min-h-app-viewport bg-ui-canvas px-4 py-12 text-ui-text sm:px-8'>
        <div className='mx-auto max-w-2xl'>
            <Link href='/game/shop' className='text-sm text-ui-primary hover:underline'>← Back to shop</Link>
            <h1 className='mt-5 text-3xl font-semibold'>Purchase status</h1>
            <div role='status' aria-live='polite' className='mt-5 rounded-2xl border border-ui-border bg-ui-panel p-6 text-sm leading-6 text-ui-muted'>
                {state === 'loading' && <p>Checking your purchase…</p>}
                {state === 'sign-in' && <p>Sign in to check this purchase. <Link href={`/login?path=${encodeURIComponent(`/game/shop/order?order=${orderId}`)}`} className='text-ui-primary underline'>Sign in</Link></p>}
                {state === 'created' && <p>Your purchase is not confirmed yet. Check again later.</p>}
                {(state === 'pending' || state === 'failed') && <PaymentMessage status={state} />}
                {state === 'fulfilled' && <p>Your purchase has been added to your game balance.</p>}
                {state === 'review' && <p>Your purchase is being reviewed. Your balance may be unavailable while we check it.</p>}
                {state === 'unavailable' && <p>We can’t check this purchase right now. Please try again later.</p>}
                {(state === 'created' || state === 'pending' || state === 'failed' || state === 'review' || state === 'unavailable') && <button type='button' onClick={() => void check()} className='mt-4 min-h-11 rounded-lg border border-ui-border px-4 py-2 font-semibold text-ui-text hover:bg-ui-raised'>Try again</button>}
            </div>
        </div>
    </div>
}

export function PaymentMessage({ status }: { status: 'pending' | 'failed' }) {
    return status === 'pending' ? <p>Your payment is processing. Check again later for your purchase status.</p> : <p>Your payment failed. Gold has not been added for this purchase.</p>
}
