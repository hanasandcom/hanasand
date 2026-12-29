import type { Metadata } from 'next'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { buildRouteMetadata } from '../seo'

export const metadata: Metadata = buildRouteMetadata({
    title: 'About Hanasand',
    description: 'Meet Eirik Hanasand and follow the history of Hanasand, from a shared code editor to AI and threat intelligence.',
    path: '/about',
    keywords: ['Hanasand', 'Eirik Hanasand', 'product history'],
})

const milestones = [
    {
        date: '2025-10', month: 'October 2025', title: 'Code sharing and password checks', href: '/s',
        detail: 'Version 1.2 added a shared code editor, a password breach checker, image uploads and short links.',
    },
    {
        date: '2025-11', month: 'November 2025', title: 'Virtual machines', href: '/vms',
        detail: 'The dashboard gained a list of virtual machines and a page for each machine.',
    },
    {
        date: '2026-04', month: 'April 2026', title: 'Monitoring and logs', href: '/monitor',
        detail: 'I added service monitoring and a log viewer, and updated the load testing tool.',
    },
    {
        date: '2026-04', month: 'April 2026', title: 'Hanasand AI', href: '/ai',
        detail: 'By April, chat let you switch models, search the web and return to earlier conversations.',
    },
    {
        date: '2026-05', month: 'May 2026', title: 'Threat Intelligence', href: '/ti',
        detail: 'I built a tool to collect reports from leak sites and make them searchable by company.',
    },
    {
        date: '2026-07', month: 'July 2026', title: 'Sandbox', href: '/sandbox',
        detail: 'I added an isolated browser for opening suspicious links and inspecting the network requests a site makes.',
    },
]

export default function AboutPage() {
    return (
        <main className='bg-ui-canvas text-ui-text'>
            <div className='mx-auto max-w-4xl px-5 py-12 sm:px-8 sm:py-20'>
                <h1 className='text-4xl font-medium tracking-[-0.05em] sm:text-5xl'>About Hanasand</h1>
                <section className='mt-10 grid gap-3 border-t border-ui-border py-8 sm:grid-cols-[11rem_1fr] sm:gap-8'>
                    <h2 className='text-lg font-medium tracking-tight'>The team</h2>
                    <div className='max-w-xl space-y-4 leading-7'>
                        <p>
                            I’m Eirik Hanasand. I build and run Hanasand on my own, from the code you use in
                            your browser to the servers it runs on.
                        </p>
                        <a href='mailto:contact@hanasand.com' className='inline-flex items-center gap-1 underline underline-offset-4'>
                            contact@hanasand.com <ArrowUpRight aria-hidden className='size-4 text-ui-danger' />
                        </a>
                    </div>
                </section>
                <section className='border-t border-ui-border pt-8'>
                    <h2 className='text-lg font-medium tracking-tight'>Product history</h2>
                    <ol className='divide-y divide-ui-border'>
                        {milestones.map(({ date, month, title, href, detail }) => (
                            <li key={href} className='grid gap-2 py-5 sm:grid-cols-[11rem_1fr] sm:gap-8'>
                                <time dateTime={date} className='text-sm leading-6 text-ui-muted'>{month}</time>
                                <div>
                                    <Link href={href} className='inline-flex items-center gap-1 font-medium hover:underline'>
                                        {title} <ArrowUpRight aria-hidden className='size-4 shrink-0 text-ui-danger' />
                                    </Link>
                                    <p className='mt-1 max-w-xl text-sm leading-6 text-ui-muted'>{detail}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </section>
            </div>
        </main>
    )
}
