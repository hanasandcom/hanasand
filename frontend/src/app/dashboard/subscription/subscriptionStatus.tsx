'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'

import Receipts from './receipts'
import Refund from './refund'
import { billingPeriod } from './spending'
import Usage, { type UsageData } from './usage'

type BillingStatus = UsageData & {
    packageSubscription?: {
        seats: number, members: string[], tier: string, monthlyNok: number, active: boolean,
        aiTokens: number, used: number, eligible: { id: string, username: string }[]
    }
    subscription: {
        planId: string
        status: string
        graceUntil?: string | null
        currentPeriodEnd?: string | null
        cancelAtPeriodEnd?: boolean
    } | null
}

export default function SubscriptionStatus({children}: {children: React.ReactNode}) {
    const [status, setStatus] = useState<BillingStatus | null>(null)
    const [revision, reload] = useState(0)
    const [ready, setReady] = useState(false)
    const [opening, setOpening] = useState(false)

    const [saving, setSaving] = useState(false)
    const [notice, setNotice] = useState('')
    useEffect(() => {
        let stopped = false
        let timer: ReturnType<typeof setTimeout>
        async function refresh(attempt: number) {
            const response = await fetch('/api/billing/status', { cache: 'no-store' })
            const data: BillingStatus | null = response.ok ? await response.json() : null
            if (stopped) return
            setStatus(data)
            setReady(true)
            if (!data?.packageSubscription && attempt < 8 && location.search.includes('checkout=success')) {
                timer = setTimeout(() => void refresh(attempt + 1).catch(() => undefined), 2000)
            }
        }
        void refresh(0).catch(() => { if (!stopped) { setStatus(null); setReady(true) } })
        return () => { stopped = true; clearTimeout(timer) }
    }, [revision])

    useEffect(() => {
        const update = () => { if (document.visibilityState === 'visible') reload(n=>n+1) }
        const timer = window.setInterval(update,120000)
        document.addEventListener('visibilitychange',update)
        return () => {
            window.clearInterval(timer)
            document.removeEventListener('visibilitychange',update)
        }
    }, [])

    const plan = status?.packageSubscription
    async function assign(members: string[]) {
        if (!plan || !status || saving) return
        setSaving(true)
        setNotice('')
        try {
            const response = await fetch('/api/billing/status', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ members }) })
            if (!response.ok) throw new Error()
            reload(n=>n+1)
        } catch { setNotice('Could not save seats. Refresh and try again.') }
        finally { setSaving(false) }
    }

    if (!ready) return <section className='mx-auto w-full max-w-2xl py-10 md:py-20'><p role='status' className='py-5 text-ui-muted'>Loading usage…</p>{children}</section>
    const usage = (planRow?: React.ReactNode) => <Usage data={status} refresh={() => reload(n => n+1)} plan={planRow}>{children}</Usage>
    if (!status?.subscription) return usage()

    async function openPortal() {
        setOpening(true)
        try {
            const response = await fetch('/api/billing/portal', { method: 'POST' })
            const payload = await response.json() as { url?: string }
            if (response.ok && payload.url && new URL(payload.url).origin === 'https://billing.stripe.com') {
                window.location.assign(payload.url)
            } else setNotice('Billing portal unavailable.')
        } catch {
            setNotice('Billing portal unavailable.')
        } finally {
            setOpening(false)
        }
    }

    const subscription = status.subscription
    const period = billingPeriod(subscription.currentPeriodEnd, subscription.cancelAtPeriodEnd)
    return usage(
        <section className='flex flex-wrap items-center justify-between gap-3 py-5' aria-label='Current subscription'>
            <div>
                <p className='text-sm font-semibold text-ui-text'>{planLabel(subscription.planId)}</p>
                <p className='text-xs text-ui-muted'>{subscription.status}{period && ' · ' + period}</p>
            </div>
            <button type='button' onClick={openPortal} disabled={opening} className='inline-flex h-9 items-center rounded-md bg-ui-panel px-3 text-sm font-medium text-ui-text hover:border-ui-primary disabled:opacity-60'>
                {opening ? 'Opening…' : subscription.status === 'past_due' ? 'Update payment method ↗' : 'Manage or cancel in Stripe ↗'}
            </button>
            {subscription.status === 'past_due' && <p role='alert'>Payment failed. Open Stripe to pay your outstanding invoice.
                {subscription.graceUntil && <> Access continues until {new Date(subscription.graceUntil).toLocaleString()}.</>}
            </p>}
            {plan?.active && <Link href='/pricing' className='text-sm hover:underline'>Change plan ↗</Link>}
            {plan?.active && <Link prefetch={false} href='/purchase' className='w-full text-sm hover:underline'>Open products ↗</Link>}
            {subscription.status === 'active' && !subscription.cancelAtPeriodEnd &&
                <p className='w-full text-xs text-ui-muted'>
                    Select Cancel subscription in Stripe to stop renewal. Access continues through the paid period.</p>}
            <Receipts renewal={subscription.status === 'active' && !subscription.cancelAtPeriodEnd
                ? subscription.currentPeriodEnd : null}/>
            <Refund plan={plan?.tier || planLabel(subscription.planId)}/>
            {plan && <div className='w-full border-t border-ui-border pt-3 text-sm'>
                <p>{plan.tier} · {plan.monthlyNok} kr/month · {plan.seats} {plan.seats === 1 ? 'seat' : 'seats'}</p>
                {plan.active ? <>
                    <p>{Math.max(0,plan.aiTokens - plan.used).toLocaleString('en-US')} tokens left · Owner keeps AI access at zero</p>
                    {plan.seats > 1 && <details className='mt-3'>
                        <summary className='cursor-pointer'>Manage seats · {plan.members.length + 1}/{plan.seats}</summary>
                        <fieldset disabled={saving}>
                            <legend>Assigned seats · {plan.members.length + 1}/{plan.seats} including you</legend>
                            {!plan.eligible.length && <p>Add team members to an organization you manage to assign seats.</p>}
                            {Array.from(new Set([...plan.eligible.map(user => user.id), ...plan.members])).map(id => (
                                <label key={id} className='flex items-center gap-2 py-2'>
                                    <input type='checkbox' checked={plan.members.includes(id)}
                                        disabled={!plan.members.includes(id) && plan.members.length >= plan.seats - 1}
                                        onChange={event => assign(event.target.checked
                                            ? [...plan.members, id] : plan.members.filter(value => value !== id))} />
                                    {plan.eligible.find(user => user.id === id)?.username || 'Former member'}
                                </label>
                            ))}
                        </fieldset></details>}
                </> : <p>Paid access inactive</p>}
            </div>}
            {notice && <p role='alert'>{notice}</p>}
        </section>
    )
}

function planLabel(value: string) {
    return value.split('-').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ')
}
