'use client'

import MachineCapacity from './machineCapacity'
import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Box, Monitor, RefreshCw, Server, GitBranch } from 'lucide-react'
import type { Services } from '../deployments/data'

type Launch = Pick<AIDeployment,'vmName'|'serviceName'|'status'|'conversationId'>

export default function Topology({targets,launches,ready}: Pick<Services,'targets'|'ready'> & {launches: Launch[]}) {
    const router = useRouter()
    const [busy,start] = useTransition()
    const [query,search] = useState('')
    const [host,focus] = useState('')
    const [active,select] = useState('')
    const machines = targets || []
    const hosts = [...new Set(machines.map(t=>t.host))].sort()
    const latest = new Map<string,Launch>()
    for (const d of launches) {
        const key = JSON.stringify([d.vmName,d.serviceName])
        if (!latest.has(key)) latest.set(key,d)
    }
    const services = (name: string)=>[...latest.values()].filter(d=>d.vmName===name)
    const matches = machines.filter(t=>(!host || host===t.host) &&
        [t.host,t.standby,t.name,t.label,t.status,
            t.kind,...services(t.name).map(d=>d.serviceName)].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    return <section className='mx-auto w-full max-w-5xl space-y-5 py-6 text-sm'>
        <header className='flex items-center justify-between'>
            <h1 className='text-3xl font-bold tracking-tight'>Infrastructure</h1>
            <button aria-label='Refresh map' className='rounded-lg p-3 hover:bg-ui-panel'
                disabled={busy} onClick={()=>start(()=>router.refresh())}>
                <RefreshCw size={17} className={busy?'animate-spin':''}/>
            </button>
        </header>
        <div className='flex flex-wrap gap-3 rounded-xl border border-ui-border bg-ui-panel p-3'>
            <input aria-label='Search infrastructure' type='search' className='min-w-0 flex-1 basis-48 bg-transparent'
                value={query} placeholder='Find host, machine or service' onChange={e=>search(e.target.value)}/>
            <select aria-label='Primary host' value={host} className='rounded-lg bg-ui-raised p-2' onChange={e=>focus(e.target.value)}>
                <option value=''>All primary hosts</option>
                {hosts.map(h=><option key={h}>{h}</option>)}
            </select>
        </div>
        <nav className='flex flex-wrap items-center gap-4 text-ui-muted'>
            <span className='mr-auto'>{targets?matches.length+' machines':'Inventory unavailable'}</span>
            <Link href='/vms'>VMs ↗</Link><Link href='/deployments'>Deployments ↗</Link>
        </nav>
        {!ready && <p>Deployment events unavailable.</p>}
        {!matches.length && targets && <p className='py-6 text-center text-ui-muted'>
            {machines.length?'No matching machines.':'No machines in this workspace.'}</p>}
        {hosts.map(h=>{
            const group = matches.filter(t=>t.host===h)
            if (!group.length) return null
            return <section key={h} className='grid items-start gap-3 border-t border-ui-border pt-5 md:grid-cols-[12rem_1fr]'>
                <button aria-pressed={host===h} onClick={()=>focus(host===h?'':h)}
                    className={'flex min-w-0 items-center gap-3 rounded-xl border'
                            + ' border-ui-border bg-ui-panel p-4 text-left aria-pressed:bg-ui-raised'}>
                    <Server size={18} className='shrink-0 text-ui-danger'/><span className='truncate'>{h}</span>
                    <span className='ml-auto text-ui-muted'>{group.length}</span>
                </button>
                <ul className='ml-4 min-w-0 border-l border-ui-border'>
                    {group.map(t=>{
                        const apps = services(t.name)
                        return <li key={t.name} className={'relative pb-3 pl-5 before:absolute before:left-0'
                            + ' before:top-6 before:w-5 before:border-t before:border-ui-border'}>
                            <button className={'flex w-full items-center gap-3 rounded-xl bg-ui-panel p-4'
                            + ' text-left hover:bg-ui-raised aria-expanded:bg-ui-raised'}
                            onClick={()=>select(active===t.name?'':t.name)} aria-expanded={active===t.name}>
                                {t.kind==='VM'?<Monitor size={16}/>:<Box size={16}/>}
                                <span className='min-w-0 flex-1 truncate'>{t.label}</span>
                                <span className='text-xs text-ui-muted'>{t.status}</span>
                            </button>
                            {active===t.name && <div className='flex flex-wrap gap-3 p-3 text-xs'>
                                <span>{[t.kind,t.name,t.os,t.cpu && 'CPU '+t.cpu,t.memory].filter(Boolean).join(' · ')}</span>
                                <Link href={'/vms/'+encodeURIComponent(t.name)}>Details ↗</Link>
                                {t.manageable && <Link prefetch={false}
                                    href={'/vms/'+encodeURIComponent(t.name)+'/console'}>Console ↗</Link>}
                            </div>}
                            {active===t.name && t.status!=='missing' && <MachineCapacity name={t.name}/>}
                            {t.standby && <p className='ml-4 flex items-center gap-2 py-2 text-xs text-ui-muted'>
                                <GitBranch size={14}/> Standby · {t.standby}</p>}
                            {!!apps.length && <div className='ml-5 border-l border-ui-border pl-4 pt-2 text-xs'>
                                <span className='text-ui-muted'>Latest launches</span>
                                {apps.map(d=><Link key={d.serviceName} href={'/ai/'+encodeURIComponent(d.conversationId)}
                                    className='flex justify-between gap-2 py-2 hover:underline'>
                                    <span className='truncate'>{d.serviceName} ↗</span>{d.status}</Link>)}
                            </div>}
                        </li>
                    })}
                </ul>
            </section>
        })}
    </section>
}
