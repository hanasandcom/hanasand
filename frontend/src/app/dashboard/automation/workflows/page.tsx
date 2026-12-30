import Builder from './builder'
import { ArrowUpRight, Radio, Globe, ChartLine, Clock, Camera, ScanEye } from 'lucide-react'
import Link from 'next/link'
import { workflows } from '../workflows'

export default function Workflows() {
    return <main className='mx-auto max-w-3xl px-5 py-10'>
        <h1 className='mb-6 text-3xl font-bold tracking-tight'>Automations</h1>
        <div className='mb-7 flex flex-wrap gap-4 text-sm text-ui-muted'>
            <Link href='/agent-activity'>Services and incidents ↗</Link>
            <Link href='/automation'>Automation center ↗</Link>
            <Link href='/automation/health'>Health checks ↗</Link>
            <Link href='/automation/cron'>Cron jobs ↗</Link>
            <Link href='/notifications'>Notifications ↗</Link>
        </div>
        <Builder/>
        <h2 className='border-t border-ui-border pt-5 text-sm text-ui-muted'>Start from a template</h2>
        {[...workflows,{key:'schedule',name:'Schedule a reminder',
            description:'Choose a one-time or recurring notification.'}].map(({key,name,description},i)=>{
            const Icon = [Globe,Radio,ChartLine,ScanEye,Camera,Clock][i]
            return <Link key={key} href={'/automation/health?setup='+key}
                className='flex items-center gap-4 rounded-xl px-2 py-4 hover:bg-ui-panel'>
                <Icon size={19} className='shrink-0 text-ui-muted'/>
                <div className='flex-1'><p className='font-medium'>{name}</p><p className='text-sm text-ui-muted'>{description}</p></div>
                <ArrowUpRight size={16}/>
            </Link>
        })}
    </main>
}
