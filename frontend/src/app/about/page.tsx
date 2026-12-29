import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowUpRight, CodeXml, Server, Activity, Sparkles, Radar, Globe, Mail, Terminal } from 'lucide-react'
import portrait from './eirik.jpg'
import { buildRouteMetadata } from '../seo'

export const metadata: Metadata = buildRouteMetadata({
    title: 'About Hanasand',
    description: 'Meet Eirik Hanasand and follow the history of Hanasand, from a shared code editor to AI and threat intelligence.',
    path: '/about',
    keywords: ['Hanasand', 'Eirik Hanasand', 'product history'],
})

const milestones = [
    {
        icon: CodeXml, color: '#e6ae60',
        date: '2025-10', month: 'October 2025', title: 'Code sharing and password checks', href: '/s',
        detail: 'Version 1.2 added a shared code editor, a password breach checker, image uploads and short links.',
    },
    {
        icon: Server, color: '#76bfaf',
        date: '2025-11', month: 'November 2025', title: 'Virtual machines', href: '/vms',
        detail: 'The dashboard gained a list of virtual machines and a page for each machine.',
    },
    {
        icon: Activity, color: '#66b2e2',
        date: '2026-04', month: 'April 2026', title: 'Monitoring and logs', href: '/monitor',
        detail: 'I added service monitoring and a log viewer, and updated the load testing tool.',
    },
    {
        icon: Sparkles, color: '#ac93e8',
        date: '2026-04', month: 'April 2026', title: 'Hanasand AI', href: '/ai',
        detail: 'By April, chat let you switch models, search the web and return to earlier conversations.',
    },
    {
        icon: Radar, color: '#ee8486',
        date: '2026-05', month: 'May 2026', title: 'Threat Intelligence', href: '/ti',
        detail: 'I built a tool to collect reports from leak sites and make them searchable by company.',
    },
    {
        icon: Globe, color: '#79c5a1',
        date: '2026-07', month: 'July 2026', title: 'Sandbox', href: '/sandbox',
        detail: 'I added an isolated browser for opening suspicious links and inspecting the network requests a site makes.',
    },
    {
        icon: Terminal, color: '#84b4ed',
        date: '2026-12', month: 'December 2026', title: 'Hanasand CLI', href: '/download',
        detail: 'I put the CLI installer on the homepage so you can get started from your terminal.',
    },
]

export default function AboutPage() {
    return (
        <main className='bg-ui-canvas text-ui-text'>
            <div className='mx-auto grid max-w-6xl items-start gap-12 px-5 py-12 sm:px-8 md:grid-cols-[2fr_3fr] md:gap-16 md:py-20 lg:gap-24'>
                <section className='md:sticky md:top-28'>
                    <h1 className='text-4xl font-medium tracking-[-0.05em] lg:text-5xl'>About Hanasand</h1>
                    <div className='relative mt-7 aspect-[3/4] w-44 overflow-hidden rounded-2xl md:w-64 lg:w-72'>
                        <Image src={portrait} alt='Eirik Hanasand' unoptimized
                            className='absolute top-[-2%] left-[-2%] h-auto w-[128%] max-w-none' />
                    </div>
                    <h2 className='mt-6 text-2xl font-medium tracking-tight'>Eirik Hanasand</h2>
                    <p className='mt-2 max-w-md leading-7 text-ui-muted'>
                        I’m the team behind Hanasand. I write the code, run the servers and answer your emails.
                    </p>
                    <a href='mailto:contact@hanasand.com' className='mt-4 inline-flex items-center gap-2 text-sm hover:underline'>
                        <Mail aria-hidden className='size-4' /> contact@hanasand.com
                    </a>
                </section>
                <section>
                    <h2 className='text-2xl font-medium tracking-tight'>Product history</h2>
                    <ol className='mt-8'>
                        {milestones.map(({ date, month, title, href, detail, icon: Icon, color }) => (
                            <li key={href} className='group relative flex gap-4 pb-9 last:pb-0 sm:gap-6'>
                                <span aria-hidden className='absolute top-11 bottom-0 left-[1.375rem] w-px bg-ui-border group-last:hidden' />
                                <span aria-hidden style={{ color, backgroundColor: color + '15', borderColor: color + '60' }}
                                    className='grid size-11 shrink-0 place-items-center rounded-full border'>
                                    <Icon className='size-5' />
                                </span>
                                <div>
                                    <time dateTime={date} className='font-mono text-xs tracking-wide text-ui-muted'>{month}</time>
                                    <h3 className='mt-1 text-xl font-medium tracking-tight'>
                                        <Link href={href} className='hover:underline hover:underline-offset-4'>
                                            {title} <ArrowUpRight aria-hidden className='inline size-4 text-ui-muted' />
                                        </Link>
                                    </h3>
                                    <p className='mt-1.5 max-w-md text-sm leading-6 text-ui-muted'>{detail}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </section>
            </div>
        </main>
    )
}
