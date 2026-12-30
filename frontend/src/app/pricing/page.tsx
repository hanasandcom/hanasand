import ClimateLink from '@/components/ClimateLink'
import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowUpRight, KeyRound, Radar, Server, ShieldCheck } from 'lucide-react'
import { buildRouteMetadata } from '../seo'
import { commercialAccessPlans, containerAccessPlans } from '@/utils/commercialAccess'
import { billingMode } from './billingMode'
import PackageBuilder from './packageBuilder'
import CheckoutButton from './checkoutButton'

export const metadata: Metadata = buildRouteMetadata({
    title: 'Pricing',
    description: 'Choose AI usage, workspace seats, compute, logs and security tools. Subscribe monthly or request a quote.',
    path: '/pricing',
    keywords: ['Hanasand pricing', 'AI workspaces', 'log volume', 'monitoring'],
})

export const dynamic = 'force-dynamic'

export default function PricingPage() {
    const mode = billingMode(process.env.STRIPE_SECRET_KEY, process.env.STRIPE_WEBHOOK_SECRET)
    return (
        <main className='mx-auto grid min-h-app-viewport max-w-[720px] content-start gap-5 px-5 py-12 text-ui-text sm:px-6 md:py-24'>
            <header className='flex flex-wrap items-center justify-between gap-3'>
                <h1 className='text-3xl font-bold tracking-tight'>Pricing</h1>
                <Link href='/subscription' className='inline-flex items-center gap-2 text-sm text-ui-muted hover:text-ui-text'>Usage & billing <ArrowUpRight size={16} /></Link>
            </header>
            <section className='grid gap-2 border-y border-ui-border py-4 text-sm'>
                <h2 className='font-semibold'>Free without an account</h2>
                <nav aria-label='Free tools' className='flex flex-wrap gap-x-5 gap-y-2 text-ui-primary'>
                    <Link href='/pwned' className='underline'>Password check</Link>
                    <Link href='/demo' className='underline'>Incident demo</Link>
                    <Link href='/intelligence' className='underline'>Exposure trends</Link>
                </nav>
            </section>
            <p className='text-sm leading-6 text-ui-muted'>
                Packages renew monthly in NOK. Customize a plan or{' '}
                <Link href='/subscription#spending-limit' className='underline'>set a spending limit</Link> before checkout.
            </p>
            <details className='text-sm'>
                <summary className='cursor-pointer'>Free workspace · 0 kr</summary>
                <p className='mt-2 text-ui-muted'>New accounts get basic AI, 3 Sandbox runs and 1 GB of logs per month.
                    Keep up to 3 small instances. They turn off when idle and never expire. No card required.</p>
                <Link href='/login?path=%2Fsetup' className='mt-3 inline-block underline'>Start free</Link>
            </details>
            <PackageBuilder testMode={mode === 'test'} unavailable={mode === 'unavailable'} />
            <ClimateLink />
            <details className='border-t border-ui-border'>
                <summary className='cursor-pointer list-none py-4 text-sm text-ui-muted after:float-right after:content-["＋"] [&::-webkit-details-marker]:hidden'>Individual add-ons</summary>
                <p className='pb-3 text-sm text-ui-muted'>These purchases have separate checkouts. Their prices are outside the package total above.</p>
                {mode !== 'live' && <p className='text-sm text-ui-muted'>
                    {mode === 'test' ? 'Stripe test mode · No real payments' : 'Checkout unavailable'}
                </p>}
                {commercialAccessPlans.map(plan => {
                    const Icon = plan.id === 'monitoring' ? ShieldCheck : Radar
                    return (
                        <div key={plan.id} className='flex flex-wrap items-center gap-3 border-b border-ui-border/60 py-4'>
                            <Icon size={18} aria-hidden className='text-ui-danger' />
                            <div className='min-w-40 grow text-sm font-medium'>{plan.name}<p className='text-xs font-normal text-ui-muted'>{plan.quota}</p></div>
                            <span className='text-sm'>{plan.priceNok} kr / month</span>
                            <fieldset disabled={mode === 'unavailable'} aria-label={plan.name + ' checkout'}>
                                <CheckoutButton plan={plan.id} />
                            </fieldset>
                        </div>
                    )
                })}
                <Link href='/subscription#container-host-options' className='flex flex-wrap items-center gap-3 border-b border-ui-border/60 py-5 text-sm hover:underline'>
                    <Server size={18} className='text-ui-danger' />Automatic failover
                    <span className='ml-auto'>{containerAccessPlans[0].priceNok} kr / container / month</span><ArrowUpRight size={16} />
                </Link>
                <Link href='/pwned' className='flex items-center gap-3 py-5 text-sm hover:underline'>
                    <KeyRound size={18} className='text-ui-danger' />Password check<span className='ml-auto'>Free</span><ArrowUpRight size={16} />
                </Link>
            </details>
        </main>
    )
}
