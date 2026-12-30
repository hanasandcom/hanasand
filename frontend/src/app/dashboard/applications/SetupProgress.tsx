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
    return <details className='rounded-xl border border-ui-border p-4' open={count<steps.length}>
        <summary className='cursor-pointer font-semibold'>First application · {count} of {steps.length} steps complete</summary>
        <ol className='mt-3 grid gap-2 sm:grid-cols-2'>{steps.map(([label,done,href])=>{
            const Icon = done ? CheckCircle2 : Circle
            return <li key={label}><Link className='flex items-center gap-2 py-2 hover:underline' href={href}>
                <Icon size={16} aria-label={done?'Complete':'Pending'}/>{label}</Link></li>
        })}</ol>
        <p className='mt-2 text-xs text-ui-muted'>Based on connected repositories, current launches and matching public ports.
            {' '}<Link href='/automation' className='underline'>Set up monitoring</Link> · <Link href='/download' className='underline'>Get the app</Link></p>
    </details>
}
