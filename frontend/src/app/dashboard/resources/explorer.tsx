'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, RefreshCw, Search } from 'lucide-react'
import { useWorkspace } from '@/components/organizations/workspaceProvider'
import { canViewHanasandInternalPages } from '@/utils/organizations/internalPageAccess'
import { getHostOverview } from '@/utils/sshKeys'
import type { Resource } from './inventory'
import { Rows } from './rows'

const categories = { All:'All', VM:'VMs', Container:'Containers', Host:'Hosts', Repository:'Repositories', Workspace:'Workspaces' }

export default function Explorer({items,machinesAvailable,sharesAvailable}: {items: Resource[],
    machinesAvailable: boolean,sharesAvailable: boolean}) {
    const {organizations,organizationId,loading,switching,unavailable} = useWorkspace()
    const allowed = !loading && !switching && !unavailable && canViewHanasandInternalPages(organizations)
    const router = useRouter()
    const [busy, start] = useTransition()
    const [query,search] = useState('')
    const [kind,choose] = useState('All')
    const [limit,show] = useState(30)
    const [hosts,setHosts] = useState<Resource[] | null>()
    useEffect(()=>{
        let active = true
        setHosts(undefined)
        if (allowed && !busy) void getHostOverview().then(({hosts})=>{
            if (active) setHosts(hosts.map(host=>({
                kind:'Host', name:host.name, detail:host.operatingSystem || '', status:host.status,
                updated:0, href:'/system/hosts/'+encodeURIComponent(host.id),
            })))
        }).catch(()=>{if (active) setHosts(null)})
        return ()=>{active=false}
    },[allowed,busy,organizationId])
    const all = allowed ? [...(hosts || []),...items] : items
    const filtered = all.filter(item=>(kind==='All'||kind===item.kind) &&
        [item.name,item.kind,item.detail,item.status].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    return <section className='mx-auto w-full max-w-4xl py-6 text-ui-text'>
        <Link href='/dashboard' className='inline-flex items-center gap-2 text-sm text-ui-muted'><ArrowLeft size={15}/> Dashboard</Link>
        <header className='my-5 flex items-center justify-between'>
            <h1 className='text-3xl font-bold tracking-tight'>Resources</h1>
            <button disabled={busy} aria-label='Refresh resources' onClick={()=>start(()=>router.refresh())}
                className='rounded-lg p-3 hover:bg-ui-panel'>
                <RefreshCw size={17} className={busy?'animate-spin':''}/>
            </button>
        </header>
        <label className='flex items-center gap-3 rounded-xl border border-ui-border bg-ui-panel px-4 py-3 focus-within:border-ui-muted'>
            <Search size={17} className='text-ui-muted'/>
            <input type='search' aria-label='Search resources' placeholder='Search by name, host or status'
                className='min-w-0 flex-1 bg-transparent text-sm outline-none'
                value={query} onChange={e=>{search(e.target.value);show(30)}}/>
        </label>
        <div className='my-3 flex w-fit max-w-full flex-wrap rounded-xl bg-ui-panel p-1'>
            {Object.entries(categories).filter(([key])=>key!=='Host'||allowed).map(([key,label])=>
                <button key={key} aria-pressed={kind===key} onClick={()=>{choose(key);show(30)}}
                    className='rounded-lg px-3 py-2 text-xs text-ui-muted aria-pressed:bg-ui-raised aria-pressed:text-ui-text'>
                    {label}</button>)}
        </div>
        <div className='mt-7 flex flex-wrap items-center gap-4 border-t border-ui-border py-4 text-xs text-ui-muted'>
            <span role='status' className='mr-auto'>{filtered.length} {filtered.length===1?'resource':'resources'}</span>
            <Link href='/vms'>Manage machines ↗</Link><Link href='/s' prefetch={false}>New workspace ↗</Link>
        </div>
        {!machinesAvailable && <p>Machine inventory unavailable.</p>}
        {!sharesAvailable && <p>Workspaces unavailable.</p>}
        {allowed && !hosts && <p>{hosts===null?'Host inventory unavailable.':'Loading hosts…'}</p>}
        <Rows items={filtered.slice(0,limit)}/>
        {!filtered.length && <p className='py-8 text-center text-sm text-ui-muted'>No matching resources.</p>}
        {filtered.length>limit && <button onClick={()=>show(limit+30)}
            className='rounded-lg bg-ui-panel px-4 py-2 text-sm'>Show more</button>}
    </section>
}
