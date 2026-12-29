import ProductDemo from './productDemo'
import Link from 'next/link'
import { ArrowRight, Boxes, CodeXml, Gauge, Globe, KeyRound, ScrollText } from 'lucide-react'

const tools = {
    workspaces: {
        title: 'Workspaces', icon: CodeXml,
        links: [['Open a workspace', '/s'], ['Repositories', '/repositories']],
    },
    compute: {
        title: 'Hosts, VMs & containers', icon: Boxes,
        links: [['Virtual machines', '/vms'], ['Containers', '/system/containers'], ['Hosts', '/system/hosts']],
    },
    testing: {
        title: 'Load testing', icon: Gauge,
        links: [['Run a service check', '/test']],
    },
    logs: {
        title: 'Logs', icon: ScrollText,
        links: [['Live logs', '/logs/realtime'], ['Search logs', '/logs/search'], ['Errors', '/logs/errors']],
    },
    sandbox: {
        title: 'Sandbox', icon: Globe,
        links: [['Open Sandbox', '/sandbox'], ['Security Scanner', '/scanner']],
    },
    passwords: {
        title: 'Password check', icon: KeyRound,
        links: [['Check a password', '/pwned']],
    },
} as const

export type Tool = keyof typeof tools

export default function HomepageTools({ pair }: { pair: [Tool, Tool] }) {
    return (
        <>
            {pair.map(id => {
                const { title, icon: Icon, links } = tools[id]
                return (
                    <section key={id} id={id} aria-labelledby={id + '-title'}
                        className='home-section'>
                        <div className='mx-auto grid max-w-[784px] items-center gap-5 px-4 py-9 md:gap-8 md:px-10 md:py-12 xl:max-w-[1440px] xl:grid-cols-2 xl:gap-14 xl:px-16 xl:py-16'>
                            <ProductDemo tool={id}>
                                <h2 id={id + '-title'} className='flex items-center gap-3 text-3xl font-medium tracking-[-0.04em] md:text-4xl'>
                                    <Icon aria-hidden className='size-5 shrink-0 text-ui-danger' />
                                    {title}
                                </h2>
                                <div className='mt-4 flex flex-wrap gap-x-6 text-sm font-semibold'>
                                    {links.map(([label, href], index) => (
                                        <Link key={href} href={href} prefetch={false}
                                            className='inline-flex min-h-11 items-center gap-2 text-ui-muted first:text-ui-text hover:underline'>
                                            {label}
                                            {index === 0 && <ArrowRight aria-hidden className='size-4 text-ui-danger' />}
                                        </Link>
                                    ))}
                                </div>
                            </ProductDemo>
                        </div>
                    </section>
                )
            })}
        </>
    )
}
