import { ArrowUpRight, Monitor, Plus } from 'lucide-react'
import Link from 'next/link'
import { inventory } from '../resources/inventory'
import { Rows } from '../resources/rows'
import UsagePulse from './usagePulse'

export default async function Personal() {
    const data = await inventory()
    if (!data) return null
    const machines = data.items.filter(r=>r.kind==='VM'||r.kind==='Container')
    const running = machines.filter(r=>r.status==='running')
    const recent = data.items.filter(r=>r.kind==='Workspace'||r.kind==='Repository').slice(0,3)
    return <section className='min-w-0 py-4 text-ui-text'>
        <header className='mb-6 flex flex-wrap items-center justify-between gap-3'>
            <h1 className='text-3xl font-bold tracking-tight'>Dashboard</h1>
            <Link href='/resources' className={'inline-flex items-center gap-2 rounded-lg bg-ui-panel px-3 py-2'
                + ' text-sm hover:bg-ui-raised'}>All resources <ArrowUpRight size={16}/></Link>
        </header>
        <div className='grid gap-7 md:grid-cols-2'>
            <div className='min-w-0'>
                <Link href='/repositories'
                    className='mb-2 flex items-center justify-between border-b border-ui-border pb-3 text-sm text-ui-muted'>
                    Recent work <ArrowUpRight size={15}/>
                </Link>
                <Rows items={recent}/>
                {!data.sharesAvailable && <p className='text-xs text-ui-muted'>Workspaces unavailable.</p>}
                {!recent.length && <Link prefetch={false} href='/s' className='flex items-center gap-2 py-4 text-sm'>
                    <Plus size={16}/> Start a workspace</Link>}
            </div>
            <div className='min-w-0'>
                <Link href='/vms' className='mb-2 flex items-center justify-between border-b border-ui-border pb-3 text-sm text-ui-muted'>
                    Machines <span>{data.machinesAvailable?running.length+' of '+machines.length+' running':'Unavailable'}</span>
                </Link>
                <Rows items={(running.length?running:machines).slice(0,3)}/>
                {!machines.length && <Link href='/vms' className='flex items-center gap-2 py-4 text-sm'>
                    <Monitor size={16}/> Manage VMs and containers</Link>}
            </div>
        </div>
        <UsagePulse/>
        <nav aria-label='Workspace shortcuts' className='mt-4 flex flex-wrap gap-5 text-sm text-ui-muted'>
            <Link href='/setup'>Set up workspace ↗</Link>
            <Link href='/timeline'>Timeline ↗</Link>
            <Link href='/infrastructure'>Infrastructure ↗</Link>
            <Link href='/deployments'>Deployments ↗</Link>
        </nav>
    </section>
}
