import InfrastructureMap from './InfrastructureMap'
import ApplicationCost from './ApplicationCost'
import { useEffect, useState } from 'react'
import { Activity, AlertTriangle, Boxes, Database, ExternalLink, GitCommitHorizontal, RefreshCw,
    Rocket, RotateCcw, ScrollText, SlidersHorizontal } from 'lucide-react'
import Link from 'next/link'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import type { Operation } from '../activity/operations'
import type { DeliveryInput } from './Delivery'
import { addresses, metric, services, serviceState, type Overview, type Unit } from './overviewModel'

const date = (iso: string)=>new Date(iso).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'})
const button='inline-flex items-center gap-2 rounded-lg border border-ui-border px-3 py-2 font-medium hover:bg-ui-raised'
function ServiceRow({unit}: {unit: Unit}) {
    const state = serviceState(unit)
    const db = unit.role==='postgres' || unit.role==='redis'
    const Icon = db ? Database : unit.role==='launch' ? Rocket : Boxes
    const href = db ? '#managed-databases' : unit.role==='launch' ? '#application-metrics' : '#compose'
    return <a href={href} onClick={()=>document.getElementById(href.slice(1))?.setAttribute('open','')}
        className='grid grid-cols-2 items-center gap-1 py-3 text-sm hover:underline sm:grid-cols-4'>
        <span className='flex items-center gap-2 font-medium'><Icon size={16}/>{services[unit.role]}</span>
        <span className={state==='Running'?'text-emerald-600 dark:text-emerald-400':'text-amber-600 dark:text-amber-400'}>
            {state} · {unit.running}/{unit.total}</span>
        <span className='text-ui-muted'>CPU {metric(unit.cpu,'%')}</span>
        <span className='text-ui-muted'>RAM {metric(unit.memory,' MiB')}</span>
        {unit.restarts>0 && <span className='col-span-2 text-xs text-ui-muted'>{unit.restarts} restarts</span>}
    </a>
}

export default function ApplicationOverview({app,input}: {app: Operation,input: DeliveryInput}) {
    const [data,setData] = useState<Overview>()
    const [attempt,reload] = useState(0)
    const [error,report] = useState('')
    const [loading,pending] = useState(true)
    const run=input.deployments.find(d=>d.id===app.id)
    const source=input.sources.find(s=>s.owned && s.deployable && s.id===run?.conversationId && s.repositoryId===run.repositoryId)
    const deploy='/applications?new=1'+(source ? '&source='+encodeURIComponent(source.id) : '')
    const release=data?.release
    const probe=data?.probe
    useEffect(()=>{
        const controller=new AbortController()
        const {signal}=controller
        pending(true)
        report('')
        void backendJsonRequest<Overview>('/service-console/'+encodeURIComponent(app.id)+'/overview',{
            signal,cache:'no-store',errorMessage:'Overview unavailable.',
            ...(attempt ? {method:'POST',body:'{}'} : {}),
        }).then(result=>{
            if (!Array.isArray(result?.domains) || !Array.isArray(result?.incidents)) throw Error()
            if (!signal.aborted) setData(result)
        }).catch(()=>{
            if (!signal.aborted) report(attempt ? 'Live check unavailable. Use a running private launch on your own unshared server.'
                : 'Overview unavailable. Deployment controls are still below.')
        }).finally(()=>{ if (!signal.aborted) pending(false) })
        return ()=>controller.abort()
    },[app.id,attempt])
    return <section aria-label='Application overview' className='grid min-w-0 gap-4 wrap-anywhere'>
        <div>
            <div className='flex flex-wrap items-center gap-3'>
                <h2 className='text-2xl font-semibold'>{app.serviceName}</h2>
                <span className='flex items-center gap-2 rounded-full bg-ui-panel px-3 py-1 text-xs font-semibold'>
                    <Activity size={14}/>Latest launch · {app.status}</span>
            </div>
            <p className='mt-1 text-sm text-ui-muted'>{app.vmName} · {date(app.updatedAt)}{app.repo && ' · '+app.repo}</p>
            {release && <p className='mt-2 flex flex-wrap items-center gap-2'>
                <GitCommitHorizontal size={16}/>{release.latest?'Current release':'Earlier active release'} · {release.environment}
                {' · '}{release.branch} <code>{release.revision?.slice(0,10)}</code></p>}
            {addresses(data,app.website).map(host=><a key={host} href={'https://'+host+'/'} target='_blank'
                rel='noopener noreferrer' className='mt-2 flex w-fit items-center gap-2 text-ui-primary underline'>
                {host}<ExternalLink size={14}/></a>)}
        </div>
        <div className='flex flex-wrap gap-2'>
            <Link className={button+' bg-ui-primary text-ui-on-primary hover:opacity-90'} href={deploy}><Rocket size={16}/>Deploy</Link>
            <Link className={button} href='#release-controls'><RotateCcw size={16}/>Review rollback</Link>
            <Link className={button} href='#application-logs'><ScrollText size={16}/>View logs</Link>
            <a className={button} href='#compose' onClick={()=>document.getElementById('compose')?.setAttribute('open','')}>
                <SlidersHorizontal size={16}/>Settings</a>
        </div>
        {data?.incidents.length ? <a href='#delivery' className='flex items-center gap-2 rounded-lg bg-ui-panel p-3'>
            <AlertTriangle size={16}/>Last 24h · {data.incidents[0].status} launch at {date(data.incidents[0].at)} · Review history
        </a> : null}
        <div className='rounded-xl border border-ui-border px-4 py-3'>
            <div className='flex flex-wrap items-center justify-between gap-2'>
                <h3 className='font-semibold'>Services</h3>
                <button type='button' disabled={loading} className={button} onClick={()=>reload(n=>n+1)}>
                    <RefreshCw size={14} className={loading?'animate-spin':''}/>{loading?'Checking…':'Check containers'}
                </button>
            </div>
            {error && <p role='status' className='py-2'>{error}</p>}
            {data && <InfrastructureMap app={app} data={data}/>}
            {data?.services && data.checkedAt ? <>
                <div className='divide-y divide-ui-border'>{data.services.map(row=><ServiceRow key={row.role} unit={row}/>)}</div>
                <p className='text-xs text-ui-muted'>Last snapshot · {date(data.checkedAt)} · Usage totals across running replicas.</p>
            </> : <p className='mt-2 text-ui-muted'>Check live CPU, memory and replica counts on a running server.</p>}
            {probe && <a className='mt-3 block border-t border-ui-border pt-3 text-xs' href='#application-metrics'>
                Launch probe · {date(probe.at)} · {probe.status===null?'No reading':probe.status?'HTTP '+probe.status:'Unreachable'}
                {' · '}{metric(probe.latency,' ms')} · CPU {metric(probe.cpu,'%')} · RAM {metric(probe.memory,' MiB')}
            </a>}
        </div>
        <ApplicationCost target={app.vmName} personal={!!input.targets?.find(t=>t.name===app.vmName)?.personal}/>
    </section>
}
