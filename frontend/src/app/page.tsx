import type { Metadata } from 'next'
import './homepage.css'
import Link from 'next/link'
import { ArrowRight, Search } from 'lucide-react'
import LogoutClient from '@/components/logout/logoutClient'
import { incidentFeedFallback } from './incidentFeed'
import { buildRouteMetadata } from './seo'
import { homepageFaqs } from './faqData'
import HomepageActivityFeed from './homepageActivityFeed'
import HomepageTools from './homepageTools'
import HomepageAI from './homepageAI'

export const revalidate = 300

export const metadata: Metadata = buildRouteMetadata({
    title: 'Hanasand AI and Threat Intelligence',
    description: 'Code with Hanasand AI, deploy VMs and containers, test services, search logs, and investigate threats in an isolated browser.',
    path: '/',
    keywords: ['hanasand', 'threat intelligence', 'ransomware monitoring', 'dark web monitoring', 'company exposure alerts'],
})

const consoleActions = [
    { label: 'Monitor companies', href: '/organizations' },
    { label: 'Review alerts', href: '/findings' },
    { label: 'Search intelligence', href: '/ti' },
    { label: 'API docs', href: '/developers' },
    { label: 'Dashboard', href: '/dashboard' },
    { label: 'Route notifications', href: '/automation?setup=dwm' },
]

export default function Page() {
    const incidentFeed = incidentFeedFallback('checking', 10)

    return (
        <main className='home-page min-h-full text-ui-text'>
            <LogoutClient logoutServer={false} />
            <HomepageAI />
            <HomepageTools pair={['workspaces', 'compute']} />
            <HomepageTools pair={['testing', 'logs']} />

            <section id='threat-actors' aria-labelledby='actors-title' className='mx-auto grid max-w-[784px] items-center gap-8 border-t border-ui-border px-4 py-10 md:px-10 xl:max-w-[1440px] xl:grid-cols-2 xl:gap-14 xl:px-16 xl:py-16'>
                <div className='grid min-w-0 grid-cols-1 gap-5'>
                    <h2 id='actors-title' className='text-3xl font-medium tracking-[-0.04em] md:text-4xl'>Threat actors</h2>
                    <p className='max-w-lg text-base leading-7 text-ui-muted'>
                        See which groups have mentioned your company or vendors. Review recent reports and follow the links to their sources.
                    </p>
                    <form action='/ti' className='home-search flex w-full max-w-xl items-center gap-3 rounded-full border px-4 py-1.5'>
                        <Search className='h-4 w-4 shrink-0 text-ui-muted' />
                        <input name='q' aria-label='Search threat intelligence' placeholder='Search a company, vendor, or domain' className='h-11 min-w-0 flex-1 bg-transparent text-sm text-ui-text outline-none placeholder:text-ui-muted/70' />
                        <button type='submit' className='home-search-button rounded-full px-4 py-2 text-sm font-semibold transition'>Search</button>
                    </form>
                    <nav aria-label='Monitoring' className='grid sm:grid-cols-2'>
                        {consoleActions.map(item => (
                            <Link key={item.href} href={item.href} className='inline-flex min-h-11 items-center gap-2 text-sm font-semibold hover:underline'>
                                {item.label} <ArrowRight aria-hidden className='size-4 text-ui-danger' />
                            </Link>
                        ))}
                    </nav>
                </div>
                <section className='min-w-0' aria-labelledby='latest-activity-title'>
                    <HomepageActivityFeed initialFeed={incidentFeed} />
                </section>
            </section>

            <HomepageTools pair={['sandbox', 'passwords']} />

            <section className='home-section home-faq' aria-labelledby='faq-title'>
                <div className='mx-auto grid max-w-[784px] gap-8 px-4 py-10 md:px-10 xl:max-w-[1440px] xl:grid-cols-2 xl:gap-14 xl:px-16 xl:py-16'>
                    <div className='grid content-start gap-4'>
                        <p className='home-eyebrow'>FAQ</p>
                        <h2 id='faq-title' className='text-3xl font-medium tracking-[-0.04em] md:text-4xl'>A few useful answers.</h2>
                    </div>
                    <div className='home-faq-list'>
                        {homepageFaqs.slice(0, 3).map(item => <FaqItem key={item.question} item={item} />)}
                        <details className='home-faq-more'>
                            <summary>More questions <span aria-hidden='true'>+</span></summary>
                            <div className='home-faq-list home-faq-expanded'>
                                {homepageFaqs.slice(3, 10).map(item => <FaqItem key={item.question} item={item} />)}
                                <Link href='/faq' className='home-faq-all inline-flex min-h-12 items-center gap-2 text-sm font-semibold'>Read all FAQs <ArrowRight className='h-4 w-4' /></Link>
                            </div>
                        </details>
                    </div>
                </div>
            </section>
        </main>
    )
}

function FaqItem({ item }: { item: (typeof homepageFaqs)[number] }) {
    return (
        <details className='home-faq-item'>
            <summary>{item.question}<span aria-hidden='true'>+</span></summary>
            <p>{item.answer}</p>
        </details>
    )
}
