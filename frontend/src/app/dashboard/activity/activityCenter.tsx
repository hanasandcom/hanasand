'use client'

import { ArrowUpRight, ChevronRight, RefreshCw, Search, Terminal } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import type { activitySummary } from './activity'
import ServiceOperations from './serviceOperations'
import type { Operation } from './operations'
import Investigate from './investigate'

type Rows = ReturnType<typeof activitySummary>
const time = (value: string) => new Date(value).toLocaleString('en-GB',{day:'numeric',month:'short',
    hour:'2-digit',minute:'2-digit',timeZone:'UTC'})

export default function ActivityCenter({ rows, targets, selected }: {
    selected?: string, rows: Rows | null, targets?: Operation[] | null
}) {
    const [query,setQuery] = useState('')
    const [filter,setFilter] = useState('All')
    const [limit,setLimit] = useState(15)
    const [refreshing,start] = useTransition()
    const router = useRouter()
    const running = rows?.some(r=>r.status==='Running')
    useEffect(()=>{
        const refresh = ()=>{ if (!document.hidden && !refreshing) start(()=>router.refresh()) }
        const timer = window.setInterval(refresh,running?6000:30000)
        document.addEventListener('visibilitychange',refresh)
        return ()=>{ window.clearInterval(timer); document.removeEventListener('visibilitychange',refresh) }
    },[router,running,refreshing])
    const matches = rows?.filter(r=>(filter==='All'||r.status===filter) &&
        [r.title,r.model,...r.tools.map(t=>t.name),...r.services.map(d=>d.serviceName)]
            .some(text=>text?.toLowerCase().includes(query.trim().toLowerCase())))
    return <section className='mx-auto w-full max-w-4xl px-4 py-10 text-ui-text sm:px-7'>
        <header className='mb-6 flex items-center justify-between gap-3'>
            <h1 className='text-3xl font-bold tracking-tight'>AI activity</h1>
            <button type='button' disabled={refreshing} onClick={()=>start(()=>router.refresh())} aria-label='Refresh AI activity'
                className='rounded-lg p-2 text-ui-muted hover:bg-ui-panel'><RefreshCw
                    className={refreshing?'animate-spin':''} size={17}/></button>
        </header>
        {targets && <ServiceOperations selected={selected} targets={targets} />}
        <label className={'flex items-center gap-3 rounded-xl border border-ui-border'
                + ' bg-ui-panel px-4 py-3 text-ui-muted focus-within:border-ui-text'}>
            <Search size={16}/><input type='search' value={query} onChange={e=>{setQuery(e.target.value);setLimit(15)}}
                aria-label='Search AI activity' placeholder='Find a chat, tool, model or service'
                className='min-w-0 flex-1 bg-transparent text-sm text-ui-text outline-none'/>
        </label>
        <div className='mt-3 mb-7 flex flex-wrap items-center justify-between gap-3'>
            <div className='flex rounded-xl bg-ui-panel p-1'>
                {['All','Running','Failed'].map(key=><button key={key} type='button' aria-pressed={filter===key}
                    onClick={()=>{setFilter(key);setLimit(15)}}
                    className='rounded-lg px-3 py-2 text-xs text-ui-muted aria-pressed:bg-ui-raised aria-pressed:text-ui-text'>
                    {key}</button>)}
            </div>
            <Investigate/>
        </div>
        <div className='flex justify-between border-t border-ui-border pt-4 pb-2 text-xs text-ui-muted'>
            <span>Conversations {matches && '· '+matches.length}</span><span>Updated · UTC</span>
        </div>
        {!matches ? <p role='alert'>Activity unavailable. Try refreshing.</p> : !matches.length ?
            <p className='py-4 text-sm text-ui-muted'>No conversations here. <Link className='text-ui-text'
                href='/ai'>Start a chat ↗</Link></p> :
            matches.slice(0,limit).map(r=><details key={r.id} className='group text-sm'>
                <summary className='flex cursor-pointer list-none items-center gap-3 rounded-lg px-1 py-3 hover:bg-ui-panel'>
                    <ChevronRight size={15} className='shrink-0 text-ui-muted group-open:rotate-90'/>
                    <span className='min-w-0 flex-1'>
                        <span className='block truncate'>{r.title}</span>
                        <span className='block truncate text-xs text-ui-muted'>
                            {[r.model,r.count ? r.count+' tool '+(r.count===1?'call':'calls'):null,
                                r.tools[0]?.name].filter(Boolean).join(' · ')}
                        </span>
                    </span>
                    <span className='text-right text-xs text-ui-muted'>
                        {r.status!=='Recent' && <span className={'block '+(r.status==='Failed'?'text-ui-danger':'text-ui-text')}>
                            {r.status}</span>}
                        {time(r.time)}
                    </span>
                </summary>
                <div className='rounded-xl bg-ui-panel p-4'>
                    <Link className='inline-flex items-center gap-1 font-medium'
                        href={'/ai/'+encodeURIComponent(r.id)}>Resume chat <ArrowUpRight size={15}/></Link>
                    {r.services.map(d=><div className='mt-3 flex flex-wrap items-center justify-between gap-2 text-xs' key={d.id}>
                        <span className='wrap-anywhere'>{d.serviceName} · {d.vmName} · {d.status}</span>
                        <Investigate service={d.serviceName+' on '+d.vmName}/>
                    </div>)}
                    {r.count>r.tools.length && <p className='mt-3 text-xs text-ui-muted'>Latest {r.tools.length} calls</p>}
                    {r.tools.map(t=><details key={t.id} className='mt-3 text-xs'>
                        <summary className='flex cursor-pointer items-center gap-2 py-1'>
                            <Terminal size={14}/><span className='min-w-0 flex-1 truncate'>{t.name}</span>
                            <span>{t.status}</span><span className='text-ui-muted'>{time(t.time)}</span>
                        </summary>
                        <pre className='max-h-56 overflow-auto rounded-lg bg-ui-canvas p-3 whitespace-pre-wrap wrap-anywhere'>
                            {t.detail || 'No output recorded'}</pre>
                    </details>)}
                </div>
            </details>)}
        {matches && matches.length>limit && <button type='button' className='mt-3 rounded-lg bg-ui-panel px-3 py-2 text-sm'
            onClick={()=>setLimit(n=>n+15)}>Show more</button>}
    </section>
}
