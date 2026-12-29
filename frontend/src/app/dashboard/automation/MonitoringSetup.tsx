import Link from '@/components/organizations/workspaceLink'
import { ArrowRight } from 'lucide-react'

const steps = [
    ['Choose a workspace', 'Select the organization that owns the watchlist and its alerts.', '/organizations'],
    ['Monitor a company', 'Review tracked names and domains or add a term to your watchlist.', '/watchlists'],
    ['Configure delivery', 'Add or test a webhook or Discord destination if you manage this workspace.', '/findings/actions'],
    ['Review findings', 'Check matches and open a case for follow-up.', '/findings'],
    ['Check delivery history', 'Review attempts and investigate unsuccessful deliveries.', '/findings/delivery'],
] as const

export default function MonitoringSetup() {
    return <section className='mx-auto w-full max-w-3xl px-4 py-8 text-ui-text'>
        <h1 className='text-3xl font-medium tracking-tight'>Dark web monitoring</h1>
        <p className='mt-3 text-ui-muted'>Choose where to start. Opening a step leaves your settings unchanged.</p>
        <ol className='my-7 divide-y divide-ui-border border-y border-ui-border'>
            {steps.map(([title, detail, href]) => <li key={href}>
                <Link href={href} prefetch={false} className='group flex items-center gap-4 py-5'>
                    <span className='flex-1'>
                        <strong className='group-hover:underline'>{title}</strong>
                        <span className='mt-1 block text-sm leading-6 text-ui-muted'>{detail}</span>
                    </span>
                    <ArrowRight size={17} aria-hidden />
                </Link>
            </li>)}
        </ol>
        <Link href='/automation/health?setup=web' className='text-sm text-ui-primary hover:underline'>Set up a website health check</Link>
    </section>
}
