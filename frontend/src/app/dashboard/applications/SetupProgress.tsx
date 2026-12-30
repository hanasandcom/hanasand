import { CheckCircle2, Circle } from 'lucide-react'
import Link from 'next/link'
import type { Operation } from '../activity/operations'
import {appLink} from './links'

export default function SetupProgress({apps, connected}: {apps: Operation[], connected: boolean}) {
    const running = apps.find(a=>a.status==='running' && !a.vmName.startsWith('preview-'))
    const launched = running || apps.find(a=>a.status==='running')
    const published = apps.find(a=>a.website)
    const steps = [
        ['Connect a repository',connected,'/applications?new=1'],
        ['Pass a launch health check',!!launched,'/applications?new=1'],
        ['Launch on a regular server',!!running,'/applications?new=1'],
        ['Publish a website',!!published,running ? appLink(running)+'#domains' : '/applications?new=1'],
    ] as const
    const count = steps.filter(([,done])=>done).length
    return <details className='border-y border-ui-border py-3' open={count<steps.length}>
        <summary className='cursor-pointer font-medium'>First application
            <span className='ml-2 text-xs font-normal text-ui-muted'>{count} of {steps.length} complete</span></summary>
        <ol className='mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-x-3'>{steps.map(([label,done,href])=>{
            const Icon = done ? CheckCircle2 : Circle
            return <li key={label}><Link className='flex min-w-0 items-center gap-2 py-2 text-sm hover:underline' href={href}>
                <Icon className={done?'shrink-0 text-emerald-500':'shrink-0 text-ui-muted'}
                    size={15} aria-label={done?'Complete':'Pending'}/>{label}</Link></li>
        })}</ol>
        <p className='mt-2 text-xs text-ui-muted'>
            {' '}<Link href='/automation' className='underline'>Set up monitoring</Link> · <Link href='/download' className='underline'>Get the app</Link></p>
    </details>
}
