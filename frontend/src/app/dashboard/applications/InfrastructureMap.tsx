import { useState } from 'react'
import { Boxes, Database, Globe, Network, Rocket, Server, Workflow } from 'lucide-react'
import Link from 'next/link'
import type { Operation } from '../activity/operations'
import { metric, routesFor, services, serviceState, type Overview, type Unit } from './overviewModel'

type Role = Unit['role']
const icons = {launch:Rocket, gateway:Network, web:Boxes, worker:Workflow, postgres:Database,
    redis:Database, database:Database, cache:Database}
const tile='flex min-w-0 items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium wrap-anywhere'
const neutral=tile+' border-ui-border bg-ui-panel hover:bg-ui-raised'
const line=<div aria-hidden className='mx-auto h-5 w-px bg-current opacity-40'/>

export default function InfrastructureMap({app,data}: {app: Operation,data: Overview}) {
    const [focus,select]=useState<Role>('launch')
    const rows=data.services ?? []
    const roles: Role[]=['launch',...rows.map(r=>r.role).filter(r=>r!=='launch')]
    const role=roles.includes(focus)?focus:'launch'
    const row=rows.find(r=>r.role===role)
    const domains=routesFor(data,role,app.guestPort)
    const port=role==='launch'?app.guestPort:role==='gateway'?data.gateway:null
    const incoming=data.edges?.filter(([,to])=>to===role).map(([from])=>from) ?? []
    const outgoing=data.edges?.filter(([from])=>from===role).map(([,to])=>to) ?? []
    const href=role==='launch'?'#application-metrics':role==='redis'||role==='postgres'?'#managed-databases':'#compose'
    const Icon=icons[role]
    function card(key: Role) {
        const Symbol=icons[key]
        return <button type='button' key={key} aria-pressed={key===role} onClick={()=>select(key)}
            className={key===role?tile+' border-current bg-ui-raised':neutral}>
            <Symbol size={15} className='shrink-0'/>{services[key]}
        </button>
    }
    return <div className='my-3 grid min-w-0 gap-3'>
        <Link href={'/vms/'+encodeURIComponent(app.vmName)} className='flex items-center gap-2 text-sm hover:underline'>
            <Server size={16}/>{app.vmName}
        </Link>
        {roles.length>1 && <div className='flex flex-wrap gap-2' aria-label='Select service'>{roles.map(card)}</div>}
        <div className='rounded-xl border border-ui-border bg-ui-raised p-3 text-center text-sm'
            style={{backgroundImage:'radial-gradient(currentColor 0.6px, transparent 0.7px)',backgroundSize:'20px 20px'}}>
            {domains.length>0 && <>
                <a href='#domains' className={neutral+' mx-auto w-fit max-w-full'}>
                    <Globe size={16} className='shrink-0'/>{domains[0]}{domains.length>1?' +'+(domains.length-1):''}
                </a>{line}
            </>}
            {!!incoming.length && <>
                <div className='flex flex-wrap justify-center gap-2'>{incoming.map(card)}</div>{line}
            </>}
            <div aria-live='polite' className='mx-auto max-w-sm rounded-xl border border-ui-border bg-ui-panel p-4 shadow-sm'>
                <h4 className='flex items-center justify-center gap-2 font-semibold'>
                    <Icon size={18}/>{role==='launch'?app.serviceName:services[role]}{port?' · '+port:''}
                </h4>
                {row ? <>
                    <p className='my-1'>{serviceState(row)} · {row.running}/{row.total} running · {row.restarts} restarts</p>
                    <p className='text-xs text-ui-muted'>CPU {metric(row.cpu,'%')} · RAM {metric(row.memory,' MiB')}</p>
                </> : <p className='my-1'>Deployment · {app.status}</p>}
                <a href={href} onClick={()=>document.getElementById(href.slice(1))?.setAttribute('open','')}
                    className='mt-2 inline-block underline'>{role==='launch'?'View metrics':'Manage service'}</a>
            </div>
            {!!outgoing.length && <>
                {line}<div className='flex flex-wrap justify-center gap-2'>{outgoing.map(card)}</div>
            </>}
        </div>
        <p className='text-xs text-ui-muted'>
            {domains.length?'Configured public route. ':port?'No confirmed public route for this port. ':''}
            {!!incoming.length && 'Used by '+incoming.map(k=>services[k]).join(', ')+'. '}
            {!!outgoing.length && 'Uses '+outgoing.map(k=>services[k]).join(', ')+'. '}
            {rows.length>0 && 'Connections reflect container configuration. '}
            {!domains.length && port && <a className='underline' href='#domains'>Manage domains</a>}
        </p>
    </div>
}
