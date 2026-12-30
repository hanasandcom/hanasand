'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import type { Package } from './estimate'

type Preview = { monthly: number, due: number, immediate: boolean, renewal: number, date: number, confirmation: string }

async function request(limits: Package, preview?: Preview, signal?: AbortSignal) {
    const response = await fetch('/api/billing/change', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
        body: JSON.stringify({ limits, date: preview?.date, confirmation: preview?.confirmation }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Check your subscription before trying again.')
    return data
}

export default function ChangePlan({ limits, name, close }: { limits: Package, name: string, close: () => void }) {
    const ref = useRef<HTMLDialogElement>(null)
    const [preview, show] = useState<Preview>()
    const [busy, setBusy] = useState(false)
    const [message, report] = useState('')
    useEffect(() => {
        ref.current?.showModal()
        const controller = new AbortController()
        request(limits, undefined, controller.signal).then(show).catch(error => {
            if (!controller.signal.aborted) report(error.message)
        })
        return () => controller.abort()
    }, [limits])
    async function confirm() {
        if (!preview || busy) return
        setBusy(true)
        try {
            const response = await request(limits, preview)
            if (!response.applied) throw new Error('Check billing for your latest plan.')
            report(preview.immediate ? 'Upgrade accepted. Your new limits will appear after payment confirmation.'
                : 'Your new plan starts at renewal. Your current limits stay in place until then.')
        } catch (error) {
            report(error instanceof Error ? error.message : 'Check your billing status.')
        } finally { setBusy(false) }
    }
    return <dialog ref={ref} aria-labelledby='plan-review' onCancel={event => busy ? event.preventDefault() : close()}
        className='m-auto w-[min(26rem,92vw)] rounded-2xl border border-ui-border bg-ui-panel p-6 text-ui-text backdrop:bg-black/60'>
        <h2 id='plan-review' className='mb-4 text-xl font-semibold'>{name} · Plan change</h2>
        {message ? <p role='status'>{message}</p> : !preview ? <p>Checking your subscription…</p> : <>
            <p className='text-sm text-ui-muted'>{preview.immediate ? 'After payment' : 'At renewal'} · {preview.monthly} kr/month</p>
            <p className='my-3 text-2xl tabular-nums'>{(preview.due / 100).toFixed(2)} kr today</p>
            <p>Renewal · {new Date(preview.renewal * 1000).toLocaleDateString()}</p>
            <p className='mt-2 text-sm text-ui-muted'>{limits.seats} {limits.seats === 1 ? 'seat' : 'seats'} · {limits.ai}M tokens
                · {limits.compute} instances · {limits.logs} GB logs</p>
            <p className='text-sm text-ui-muted'>{limits.browser} Sandbox runs · {limits.checks} load tests · {limits.intel} searches/day
                · {limits.monitoring} watch terms · {limits.scanner} targets</p>
            <button type='button' disabled={busy} onClick={confirm} className='mt-5 w-full rounded-lg bg-ui-text py-3 text-ui-canvas'>
                {busy ? 'Confirming…' : preview.immediate ? 'Confirm and pay' : 'Schedule change'}</button>
        </>}
        <div className='mt-5 flex justify-between text-sm'>
            <button type='button' disabled={busy} onClick={close}>Close</button>
            {!busy && <Link href='/subscription'>Usage &amp; billing ↗</Link>}
        </div>
    </dialog>
}
