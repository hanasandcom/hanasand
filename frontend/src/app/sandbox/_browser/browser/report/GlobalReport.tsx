'use client'
import {WatchDomain} from '@/components/ti/WatchDomain'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, Globe2, Network, FileCode2, Terminal, Clock3 } from 'lucide-react'
import { browserApiBase } from '../browserSetup'
import { ReportLoading } from './ReportLoading'

type Metrics = Record<'requests'|'responses'|'failed'|'domains'|'frames'|'errors'|'warnings'|'navigation'|'forms'|'scripts'|'obfuscated'|'median'|'slowest', number|null> & {statuses: number[]}

export default function GlobalReport({host,day}: {host: string; day: string}) {
    const [metrics,setMetrics] = useState<Metrics|null>()
    useEffect(()=>{
        const controller=new AbortController()
        fetch(browserApiBase+'/browser/global-activity/'+encodeURIComponent(host)+'/'+encodeURIComponent(day),{credentials:'omit',signal:controller.signal})
            .then(async response=>{
                if(!response.ok)throw Error()
                const data=await response.json()
                if(!controller.signal.aborted)setMetrics(data.metrics)
            }).catch(()=>{if(!controller.signal.aborted)setMetrics(null)})
        return ()=>controller.abort()
    },[host,day])
    if(metrics===undefined)return <ReportLoading/>
    return <main className='min-h-full bg-ui-canvas px-4 py-6 text-ui-text sm:px-6 sm:py-10'>
        <section className='mx-auto max-w-2xl'>
            <Link href='/sandbox' className='inline-flex items-center gap-2 text-sm text-ui-muted hover:text-ui-text'><ArrowLeft className='size-4'/>Sandbox</Link>
            <div className='mt-7 flex items-center justify-between'>
                <h1 className='min-w-0 text-3xl font-semibold tracking-tight [overflow-wrap:anywhere]'>{host}</h1>
                <WatchDomain target={host}/>
            </div>
            {!metrics ? <p className='mt-5'>This global report is unavailable.</p> : <Evidence data={metrics} day={day}/>}
        </section>
    </main>
}

function Evidence({data:m,day}: {data: Metrics; day: string}) {
    const sections = [
        {label:'Network',Icon:Network,rows:[['Requests',m.requests],['Responses',m.responses],['Failed or blocked',m.failed],['Domains',m.domains]]},
        {label:'Recorded HTTP responses',Icon:Network,rows:m.statuses.map((n,i)=>[(i+2)+'xx',n||null])},
        {label:'Request timings',Icon:Clock3,rows:[['50th percentile',m.median],['Slowest',m.slowest]],unit:' ms'},
        {label:'Page',Icon:FileCode2,rows:[['Frames',m.frames],['Forms',m.forms],['Scripts',m.scripts],['Obfuscated scripts',m.obfuscated]]},
        {label:'Console',Icon:Terminal,rows:[['Warnings',m.warnings],['Errors',m.errors],['Navigation errors',m.navigation]]},
    ]
    return <>
        <p className='mt-3 flex items-center gap-2 text-xs text-ui-muted'><Globe2 className='size-4'/>Global report · {new Date(day).toLocaleDateString(undefined,{dateStyle:'medium',timeZone:'UTC'})}</p>
        <p className='my-6 text-sm'>{m.navigation ? 'The browser recorded a navigation error.' : !m.frames && m.requests==null ? 'No page frame or network summary was saved.' : 'Recorded during this run.'} Private content is omitted.</p>
        {sections.map(({label,Icon,rows,unit})=>{
            const recorded=rows.filter(([,value])=>value!=null)
            if(!recorded.length)return null
            return <section key={label} className='border-t border-ui-border py-4'>
                <h2 className='flex items-center gap-2 text-sm font-medium'><Icon className='size-4'/>{label}</h2>
                <dl className='mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4'>{recorded.map(([key,value])=><div key={key}><dt className='text-xs text-ui-muted'>{key}</dt><dd className='mt-1 text-lg tabular-nums'>{value}{unit}</dd></div>)}</dl>
            </section>
        })}
    </>
}
