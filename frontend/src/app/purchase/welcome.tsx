'use client'

import { goals } from './goals'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, Check, Globe, Sparkles, Radar, ShieldCheck } from 'lucide-react'
import { commercialAccessPlans } from '@/utils/commercialAccess'

type Order = { amount: number, plan: string, subscription: string, live: boolean, invoice?: string }
type Access = { planId: string, quotas: { subscriptionId?: string, tier?: string, aiTokens?: number } }

export default function Welcome(order: Order) {
    const { plan, subscription } = order
    const [access, setAccess] = useState<Access>()
    const [waiting, setWaiting] = useState(false)
    const [retry, setRetry] = useState(0)
    useEffect(() => {
        const controller = new AbortController()
        let timer: ReturnType<typeof setTimeout>
        async function check(attempt: number) {
            const result = await fetch('/api/billing/status', { cache: 'no-store',
                signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) })
                .then(r => r.ok ? r.json() : null).catch(() => null)
            if (controller.signal.aborted) return
            const entry = result?.entitlements?.find((item: Access) => item.planId === plan &&
                (plan !== 'workspace-package' || item.quotas.subscriptionId === subscription))
            if (entry) setAccess(entry)
            else if (attempt < 7) timer = setTimeout(() => void check(attempt + 1), 2000)
            else setWaiting(true)
        }
        void check(0)
        return () => { controller.abort(); clearTimeout(timer) }
    }, [plan, subscription, retry])

    return <PurchaseView {...order} access={access} waiting={waiting} onRetry={() => { setWaiting(false); setRetry(n => n+1) }}/>
}

export function PurchaseView({ amount, plan, live, invoice, access, waiting, onRetry }: Order & {
    access?: Access, waiting: boolean, onRetry: () => void
}) {
    const name = access?.quotas.tier || commercialAccessPlans.find(p => p.id === plan)?.name
    const [primary, ...others] = [
        { href: '/ai', label: 'Start a chat with Hanasand AI', icon: Sparkles },
        { href: '/sandbox', label: 'Open a link in Sandbox', icon: Globe },
        { href: '/intelligence', label: 'Explore threat intelligence', icon: Radar },
        { href: '/watchlists', label: 'Set up monitoring', icon: ShieldCheck },
    ].filter(item => plan === 'workspace-package' || item.href === (plan === 'monitoring' ? '/watchlists' : '/intelligence'))
    return <section className='text-center' aria-live='polite'>
        <div className='relative mx-auto mb-7 grid size-14 place-items-center rounded-full bg-emerald-400/15
            text-emerald-500 ring-1 ring-emerald-400/30'>
            <span className='absolute inset-0 rounded-full bg-emerald-400/20 motion-safe:animate-[ping_1s_ease-out_1]'/>
            <Check className='size-7'/>
        </div>
        <p className='text-sm text-ui-muted'>{live ? 'Payment received' : 'Test payment'} · {amount} kr</p>
        <h1 className='mt-3 text-3xl font-bold tracking-tight sm:text-4xl'>
            {access ? (name || 'Your plan') + ' is active' : 'Activating your plan…'}</h1>
        {access ? <>
            <p className='mt-3 text-ui-muted'>
                Thank you for joining Hanasand.
                {access.quotas.aiTokens ?
                    ' Your plan includes ' + access.quotas.aiTokens.toLocaleString('en-US') + ' AI tokens a month.' : ''}</p>
            <div className='mt-10 space-y-1 text-left'>
                {others.length > 0 && <h2 className='mb-4 text-sm font-medium'>What would you like to do first?</h2>}
                {others.length > 0 && <div className='flex flex-wrap gap-2 pb-3'>
                    {goals.map(goal => <Link key={goal.id} href={'/setup?goal=' + goal.id} prefetch={false}
                        className='rounded-lg bg-ui-panel px-3 py-2 text-sm hover:bg-ui-raised'>{goal.title}</Link>)}
                </div>}
                {[primary, ...others].map(({href,label,icon:Icon}, index) =>
                    <Link key={href} href={href} className={'flex items-center gap-3 rounded-xl px-4 py-4 text-sm font-medium transition ' +
                        (index ? 'hover:bg-ui-panel' : 'bg-ui-text text-ui-canvas hover:opacity-90')}>
                        <Icon className='size-4'/>{label}<ArrowRight className='ml-auto size-4'/>
                    </Link>)}
            </div>
        </> : waiting ? <div className='my-6 text-sm'>Activation is taking longer than usual. No further payment is needed.
            <button className='mx-auto mt-4 block underline' onClick={onRetry}>Check again</button>
        </div> : <p className='mt-4 text-ui-muted'>Checking access to your products…</p>}
        <div className='mt-8 flex justify-center gap-5 text-sm text-ui-muted'>
            {invoice && <a className='hover:underline' href={invoice} target='_blank' rel='noopener noreferrer'>View receipt ↗</a>}
            <Link className='hover:underline' href='/subscription'>Manage subscription</Link>
        </div>
    </section>
}
