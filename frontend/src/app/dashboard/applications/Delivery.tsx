import Link from 'next/link'
import { useEffect, useState } from 'react'
import { GitBranch, Rocket, Server } from 'lucide-react'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import type { Operation } from '../activity/operations'
import { historyStats, type DeliveryEvent } from './deliveryModel'
import GitPreviews from '../deployments/GitPreviews'
import type { Services } from '../deployments/data'

export type DeliveryInput = Pick<Services,'sources'|'targets'|'deployments'>

export default function Delivery({app, input}: {app: Operation, input: DeliveryInput}) {
    const [events, setEvents] = useState<DeliveryEvent[] | null>()
    const [refresh, retry] = useState(0)
    const target = input.targets?.find(t=>t.name===app.vmName)
    const run = input.deployments.find(d=>d.id===app.id)
    const source = input.sources.find(s=>s.owned && s.deployable && s.id===run?.conversationId && s.repositoryId===run.repositoryId)
    const stats = historyStats(events || [])
    const preview = app.vmName.startsWith('preview-')
    useEffect(()=>{
        const controller = new AbortController()
        const {signal} = controller
        void backendJsonRequest<{history: DeliveryEvent[]}>('/service-console/'+encodeURIComponent(app.id)+'/delivery',{
            cache:'no-store',signal,errorMessage:'History unavailable',
        }).then(data=>{if (!signal.aborted) setEvents(Array.isArray(data.history)?data.history:null)})
            .catch(()=>{if (!signal.aborted) setEvents(null)})
        return ()=>controller.abort()
    },[app.id,refresh])
    return <section id='delivery' className='grid min-w-0 grid-cols-1 scroll-mt-20 gap-3 border-t border-ui-border py-4 wrap-anywhere'>
        <h3 className='flex items-center gap-2 text-lg font-semibold'><GitBranch size={18}/>Continuous delivery</h3>
        <p className='wrap-anywhere'>{source ? source.name+' · '+source.branch : app.repo || 'Repository unavailable'}</p>
        <div className='flex flex-wrap gap-4'>
            <Link href={'/applications?new=1'+(source ? '&source='+encodeURIComponent(source.id) : '')}
                className='flex items-center gap-2 font-semibold underline'><Rocket size={16}/>Configure next deployment</Link>
            <Link className='underline' href='#release-controls'>Compare, promote or roll back</Link>
        </div>
        {preview ? <GitPreviews {...input} scope={app.vmName}/> : <p>Use a private preview to test pushes. For production, enable branch checks in release controls and approve a specific revision before rollout.</p>}
        {target && <div className='flex flex-wrap items-center justify-between gap-2 py-1 text-sm'>
            <p className='flex items-center gap-2'><Server size={16}/>Primary host · {target.host}</p>
            <p>{target.standby ? 'Standby host · '+target.standby : 'No standby host configured.'}</p>
            <Link href={'/vms/'+encodeURIComponent(target.name)} className='underline'>Manage host failover</Link>
        </div>}
        <div className='flex flex-wrap items-center justify-between gap-2'>
            <h4 className='font-semibold'>Last 30 days · up to 50 launches</h4>
            <button className='underline' onClick={()=>retry(n=>n+1)}>Refresh</button></div>
        {events === undefined ? <p>Loading history…</p> : events === null ? <p>History unavailable. Refresh the application if it was redeployed.</p>
            : !events.length ? <p>No recent launches.</p> : <>
                <p>{stats.passed} running · {stats.failed} failed or blocked{stats.median!==null && ' · Median successful launch '+stats.median+'s'}</p>
                <ol className='max-h-56 divide-y divide-ui-border overflow-auto'>
                    {events.map(event=><li key={event.id} className='flex flex-wrap justify-between gap-2 py-2'>
                        <time dateTime={event.started}>{new Date(event.started).toLocaleString()}</time>
                        {input.deployments.some(d=>d.id===event.id) ? <Link className='underline' href={'/deployments#run-'+encodeURIComponent(event.id)}>{event.status}</Link> : <span>{event.status}</span>}
                    </li>)}
                </ol>
            </>}
    </section>
}
