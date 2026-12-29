import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowUpRight, KeyRound, Radar, Server, ShieldCheck } from 'lucide-react'
import { buildRouteMetadata } from '../seo'
import { commercialAccessPlans, containerAccessPlans } from '@/utils/commercialAccess'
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
    return (
        <main className='mx-auto grid min-h-app-viewport max-w-[720px] content-start gap-5 px-5 py-12 text-ui-text sm:px-6 md:py-24'>
            <header className='flex flex-wrap items-center justify-between gap-3'>
                <h1 className='text-3xl font-bold tracking-tight'>Pricing</h1>
                <Link href='/subscription' className='inline-flex items-center gap-2 text-sm text-ui-muted hover:text-ui-text'>Usage & billing <ArrowUpRight size={16} /></Link>
            </header>
            <p className='text-sm leading-6 text-ui-muted'>Choose a monthly package or adjust the quantities to see your total in NOK. Try the <Link href='/pwned' className='underline'>free password check</Link> without an account.</p>
            <PackageBuilder testMode={!process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')} />
            <details className='border-t border-ui-border'>
                <summary className='cursor-pointer list-none py-4 text-sm text-ui-muted after:float-right after:content-["＋"] [&::-webkit-details-marker]:hidden'>Individual add-ons</summary>
                <p className='pb-3 text-sm text-ui-muted'>These purchases have separate checkouts. Their prices are outside the package total above.</p>
                {commercialAccessPlans.map(plan => {
                    const Icon = plan.id === 'monitoring' ? ShieldCheck : Radar
                    return (
                        <div key={plan.id} className='flex flex-wrap items-center gap-3 border-b border-ui-border/60 py-4'>
                            <Icon size={18} aria-hidden className='text-ui-danger' />
                            <div className='min-w-40 grow text-sm font-medium'>{plan.name}<p className='text-xs font-normal text-ui-muted'>{plan.quota}</p></div>
                            <span className='text-sm'>{plan.priceNok} kr / month</span>
                            <CheckoutButton plan={plan.id} />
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
