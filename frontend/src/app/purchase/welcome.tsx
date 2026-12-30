'use client'

import { goals } from './goals'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowRight, Check, Globe, Sparkles, Radar, ShieldCheck, Blocks, GitBranch, Activity } from 'lucide-react'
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
        { href: '/ai', label: 'Hanasand AI', icon: Sparkles },
        { href: '/sandbox', label: 'Sandbox', icon: Globe },
        { href: '/intelligence', label: 'Explore threat intelligence', icon: Radar },
        { href: '/watchlists', label: 'Set up monitoring', icon: ShieldCheck },
    ].filter(item => plan === 'workspace-package' || item.href === (plan === 'monitoring' ? '/watchlists' : '/intelligence'))
    const icons = { build: Blocks, deploy: GitBranch, monitor: Activity }
    return <section className='min-w-0 wrap-anywhere' aria-live='polite'>
        <p className='flex items-center gap-2 text-sm text-ui-muted'>
            <span className='grid size-6 shrink-0 place-items-center rounded-full bg-emerald-500/10 text-emerald-500'>
                <Check className='size-4'/>
            </span>
            {live ? 'Payment received' : 'Test payment'} · {amount} kr
        </p>
        <h1 className='mt-4 text-3xl font-semibold tracking-tight'>
            {access ? (name || 'Your plan') + ' is active' : 'Activating your plan…'}</h1>
        {access ? <>
            {!!access.quotas.aiTokens && <p className='mt-2 text-sm text-ui-muted'>
                {access.quotas.aiTokens.toLocaleString('en-US')} AI tokens per month</p>}
            {others.length > 0 && <nav aria-label='Workspace setup' className='mt-8'>
                <h2 className='mb-2 text-sm font-medium'>What would you like to do first?</h2>
                {goals.map(goal => {
                    const Icon = icons[goal.id]
                    return <Link key={goal.id} href={'/setup?goal=' + goal.id} prefetch={false}
                        className='group flex min-h-13 items-center gap-3 border-b border-ui-border py-3 text-sm hover:text-ui-primary'>
                        <Icon className='size-4 shrink-0 text-ui-muted'/>{goal.title}
                        <ArrowRight className='ml-auto size-4 shrink-0 text-ui-muted
                            motion-safe:transition-transform group-hover:translate-x-1'/>
                    </Link>
                })}
            </nav>}
            <nav aria-label='Included products' className='mt-6 flex flex-wrap gap-x-5 gap-y-1'>
                {[primary, ...others].map(({href,label,icon:Icon}) =>
                    <Link key={href} href={href}
                        className='inline-flex min-h-10 items-center gap-2 text-sm text-ui-muted hover:text-ui-text'>
                        <Icon className='size-4 shrink-0'/>{label}
                    </Link>)}
            </nav>
        </> : waiting ? <div className='my-6 text-sm'>Activation is taking longer than usual. No further payment is needed.
            <button className='mx-auto mt-4 block underline' onClick={onRetry}>Check again</button>
        </div> : <p className='mt-4 text-ui-muted'>Checking access to your products…</p>}
        <div className='mt-8 flex flex-wrap gap-x-5 gap-y-2 border-t border-ui-border pt-4 text-xs text-ui-muted'>
            {invoice && <a className='hover:underline' href={invoice} target='_blank' rel='noopener noreferrer'>View receipt ↗</a>}
            <Link className='hover:underline' href='/subscription'>Manage subscription</Link>
        </div>
    </section>
}
