import { useEffect, useState } from 'react'
import Link from 'next/link'
import useVMMetrics from '@/components/vms/useVMMetrics'
import { backendJsonRequest } from '@/utils/auth/backendJsonRequest'
import type { AgentAutomation } from '@/utils/automations/client'

const empty: VMMetrics[] = []
type Routes = { hostname: string, services: { id: string, hostname: string | null, type: string, port: number }[] }

export default function ServiceResources({name, monitor}: {name: string, monitor?: AgentAutomation}) {
    const {metrics, error} = useVMMetrics(name, empty)
    const [routes, setRoutes] = useState<Routes | null>()
    useEffect(()=>{
        const controller = new AbortController()
        void backendJsonRequest<Routes>('/vm/'+encodeURIComponent(name)+'/public-services', {
            signal: controller.signal, cache:'no-store', errorMessage:'Routes unavailable.',
        }).then(result=>setRoutes(Array.isArray(result?.services) ? result : null)).catch(()=>setRoutes(null))
        return ()=>controller.abort()
    },[name])
    const row = metrics.slice().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0]
    const usage = (used: unknown,total: unknown) => used!=null && Number(total)>0 ?
        Math.round(100*Number(used)/Number(total))+'%' : '—'
    return <section className='grid gap-2 rounded-lg border border-ui-border p-3 text-xs'>
        <h4 className='font-semibold'>VM resources and routes</h4>
        {error || !row ? <p>{error || 'No VM samples yet.'}</p> : <>
            <div className='flex flex-wrap gap-4'>
                <span>CPU {row.cpu_usage_percent==null?'—':Math.round(Number(row.cpu_usage_percent))+'%'}</span>
                <span>Memory {usage(row.ram_used_mb,row.ram_total_mb)}</span>
                <span>Disk {usage(row.disk_used_mb,row.disk_total_mb)}</span>
            </div>
            <p className='text-ui-muted'>Sampled {new Date(row.created_at).toLocaleString()}</p>
        </>}
        {routes ? <div className='break-all'>{routes.hostname}
            {routes.services.map(s=><p key={s.id}>{s.hostname || 'No hostname'} · {s.type} · Guest port {s.port}</p>)}
        </div> : <p>{routes===null?'Routes unavailable.':'Loading routes…'}</p>}
        {monitor?.certificateStatus && monitor.certificateStatus!=='not_applicable' &&
            <p>Monitor certificate · {monitor.certificateStatus}
                {monitor.certificateExpiresAt && ' · Expires '+new Date(monitor.certificateExpiresAt).toLocaleDateString()}</p>}
        <Link className='underline' href='/deployments#saved-access'>Manage saved variables and deployment access</Link>
    </section>
}
