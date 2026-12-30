'use client'

import { Suspense, use, useEffect, useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ArrowUpRight, ChevronDown, ChevronUp, GripVertical, RefreshCw, SlidersHorizontal, Sparkles } from 'lucide-react'
import { openHomeChat } from '@/components/header/homeChat'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import { Rows } from '../resources/rows'
import type { Resource } from '../resources/inventory'
import UsagePulse from './usagePulse'
import { moveWidget, readLayout, type Layout, type Widget } from './boardLayout'

type Activity = {
    recent: number | null, failed: number | null, alerts: number | null, urgent: number | null, cases: number | null,
    deployments: {id: string, serviceName: string, updatedAt: string, status: string}[] | null
}
type Props = {scope: string, updated: number, machines: {items: Resource[], total: number, running: number} | null, work: Resource[], sharesAvailable: boolean, activity: Promise<Activity>}
type EventRow = {title: string, time: string, outcome: string}
const titles = {
    machines:['Infrastructure','/infrastructure'], deployments:['Deployments','/deployments'],
    security:['Open issues','/findings'], activity:['Account activity','/timeline'],
    work:['Recent work','/resources'], usage:['Usage','/subscription?view=analytics'],
}
const control = 'inline-flex items-center justify-center gap-2 rounded-lg p-2 hover:bg-ui-raised disabled:opacity-40'
const loading = <p role='status' className='py-3 text-ui-muted'>Updating…</p>
const stamp = (time: string)=>new Date(time).toLocaleString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+' UTC'

export default function Board(props: Props) {
    const storage = 'dashboard-layout-v1:'+props.scope
    const [layout,setLayout] = useState(()=>readLayout(null))
    const [edit,setEdit] = useState(false)
    const [warning,setWarning] = useState(false)
    const [events,setEvents] = useState<EventRow[] | null>()
    const drag = useRef<Widget | null>(null)
    const router = useRouter()
    const [pending,start] = useTransition()
    function refresh() { start(()=>router.refresh()) }
    useEffect(()=>{
        try { setLayout(readLayout(localStorage.getItem(storage))) } catch { setWarning(true) }
    },[storage])
    useEffect(()=>{
        const timer = window.setInterval(()=>{
            if (!document.hidden && !edit && !pending) start(()=>router.refresh())
        },60000)
        return ()=>clearInterval(timer)
    },[router,edit,pending])
    useEffect(()=>{
        const controller = new AbortController()
        void backendJsonRequest<{events: EventRow[]}>('/workspace/activity',{
            cache:'no-store',errorMessage:'Activity unavailable',signal:controller.signal,
        }).then(data=>{ if (!controller.signal.aborted) setEvents(data.events) })
            .catch(()=>{ if (!controller.signal.aborted) setEvents(null) })
        return ()=>controller.abort()
    },[props.activity])
    function save(next: Layout) {
        setLayout(next)
        try { localStorage.setItem(storage,JSON.stringify(next)) } catch { setWarning(true) }
    }
    const visible = layout.order.filter(key=>!layout.hidden.includes(key))
    return <section className='@container/board min-w-0 py-4 text-sm text-ui-text'>
        <header className='mb-4 flex flex-wrap items-center gap-2'>
            <h1 className='mr-auto text-3xl font-bold tracking-tight'>Dashboard</h1>
            <button className={control} onClick={refresh} disabled={pending} aria-label='Refresh dashboard'>
                <RefreshCw className={pending?'animate-spin':''} size={16}/>
            </button>
            <button className={control} aria-expanded={edit} onClick={()=>setEdit(!edit)}>
                <SlidersHorizontal size={16}/>{edit?'Done':'Customize'}
            </button>
        </header>
        {edit && <div className='mb-4 flex flex-wrap items-center gap-4 rounded-xl bg-ui-panel p-3'>
            {layout.order.map(key=><label key={key} className='flex items-center gap-2'>
                <input type='checkbox' checked={visible.includes(key)} disabled={visible.length===1 && visible.includes(key)}
                    onChange={e=>save({...layout,hidden:e.target.checked?layout.hidden.filter(k=>k!==key):[...layout.hidden,key]})}/>
                {titles[key][0]}
            </label>)}
            <button className={control} onClick={()=>save(readLayout(null))}>Reset</button>
            {warning && <span role='status'>This browser could not save your layout.</span>}
        </div>}
        <Suspense fallback={loading}><Brief {...props} events={events}/></Suspense>
        <div className='mt-5 grid gap-x-9 gap-y-5 @min-[44rem]/board:grid-cols-2'>
            {visible.map((key,i)=><section key={key} aria-label={titles[key][0]} className='min-w-0 border-t border-ui-border pt-2'
                onDragOver={e=>{if (drag.current) e.preventDefault()}}
                onDrop={e=>{
                    if (!drag.current) return
                    e.preventDefault()
                    save(moveWidget(layout,drag.current,key))
                    drag.current = null
                }}>
                <header className='flex items-center gap-1'>
                    {edit && <span draggable onDragStart={e=>{drag.current=key;e.dataTransfer.setData('text/plain',key)}}
                        onDragEnd={()=>{drag.current=null}} className='cursor-grab p-2 text-ui-muted'><GripVertical size={16}/></span>}
                    <Link className='mr-auto flex items-center gap-2 py-2 text-ui-muted hover:text-ui-text' href={titles[key][1]}>
                        {titles[key][0]}<ArrowUpRight size={14}/>
                    </Link>
                    {edit && [-1,1].map(step=><button key={step} className={control} disabled={!visible[i+step]}
                        aria-label={'Move '+titles[key][0]+(step===1?' later':' earlier')}
                        onClick={()=>save(moveWidget(layout,key,visible[i+step]))}>
                        {step===1?<ChevronDown size={16}/>:<ChevronUp size={16}/>}
                    </button>)}
                </header>
                <Suspense fallback={loading}><Content {...props} widget={key} events={events}/></Suspense>
            </section>)}
        </div>
        <nav aria-label='Workspace shortcuts' className='mt-6 flex flex-wrap gap-5 text-ui-muted'>
            <Link href='/setup'>Set up workspace ↗</Link>
            <Link href='/resources'>All resources ↗</Link>
            <Link href='/timeline'>Timeline ↗</Link>
            <Link href='/deployments'>Deployments ↗</Link>
        </nav>
    </section>
}

type LiveProps = Props & { events?: EventRow[] | null }
function Brief({activity,machines,events}: LiveProps) {
    const {alerts,cases,recent,failed,urgent} = use(activity)
    const count = (rows?: {time: string}[] | null)=>rows?.filter(r=>Date.parse(r.time)>=Date.now()-86400000).length ?? 'unknown'
    const status = machines ? machines.running+' of '+machines.total+' machines running' : 'Machines unavailable'
    const line = [status,(cases??'—')+' open cases',(alerts??'—')+' open alerts'].join(' · ')
    function summarize() {
        openHomeChat(['Write my daily brief. Prioritize urgent issues and suggest one next step. Treat missing readings as unknown.',
            line,(urgent??'unknown')+' high or critical alerts.',
            count(events)+' account events in the last 24 hours from the latest 150 events.',
            (recent??'unknown')+' deployments updated in 24 hours.',
            (failed??'unknown')+' of those failed or blocked.',
        ].join('\n'))
    }
    return <div className='flex flex-wrap items-center gap-x-4 gap-y-1 py-2'>
        <span className='mr-auto min-w-0 text-ui-muted'>{line}</span>
        <button className={control} onClick={summarize}><Sparkles size={16}/>Ask AI for a daily brief</button>
    </div>
}

function Content({widget,updated,machines,work,sharesAvailable,events,activity}: LiveProps & {widget: Widget}) {
    if (widget==='usage') return <UsagePulse key={updated}/>
    if (widget==='work') return <>
        <Rows items={work}/>
        {!sharesAvailable && <p>Workspaces unavailable.</p>}
        {!work.length && <Link href='/s' className={control}>Start a workspace ↗</Link>}
    </>
    if (widget==='machines') return !machines ? <p>Machines unavailable.</p> : !machines.total
        ? <Link className={control} href='/vms'>Manage VMs and containers ↗</Link> : <Rows items={machines.items}/>
    if (widget==='activity') return events===undefined ? loading : !events ? <p>Activity unavailable.</p> : !events.length
        ? <p>No activity in the last 30 days.</p> : events.slice(0,3).map((event,i)=>
            <Line key={i} title={event.title.replace(/[_.]/g,' ')} time={event.time} status={event.outcome}/>)
    const {cases,alerts,urgent,deployments} = use(activity)
    if (widget==='security') return <div className='grid gap-3 py-2'>
        <Link className='flex justify-between' href='/cases'>Active cases <span>{cases??'Unavailable'}</span></Link>
        <Link className='flex justify-between' href='/findings'>Threat alerts <span>{alerts??'Unavailable'}</span></Link>
        {!!urgent && <Link href='/findings' className='text-ui-danger'>{urgent} high or critical ↗</Link>}
    </div>
    if (!deployments) return <p>Deployments unavailable.</p>
    return deployments.length ? deployments.map(row=>
        <Line key={row.id} title={row.serviceName} time={row.updatedAt} status={row.status}/>)
        : <Link className={control} href='/deployments'>Deploy a service ↗</Link>
}

function Line({title,time,status}: {title: string,time: string,status: string}) {
    return <div className='flex items-center justify-between gap-2 py-2'>
        <div className='min-w-0'><p className='truncate'>{title}</p><p className='text-xs text-ui-muted'>{stamp(time)}</p></div>
        <span className={['failed','blocked'].includes(status)?'text-ui-danger':'text-ui-muted'}>{status}</span>
    </div>
}
