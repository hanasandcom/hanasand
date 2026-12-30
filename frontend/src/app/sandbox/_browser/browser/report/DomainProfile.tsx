'use client'
import {useState,useEffect} from 'react'
import {ArrowLeft,ArrowUpRight,RotateCw} from 'lucide-react'
import Link from 'next/link'
import {WatchDomain} from '@/components/ti/WatchDomain'
import {ProfileLink} from '@/components/ti/ProfileLink'
import {browserApiBase} from '../browserSetup'
import {getOrCreateBrowserClientId} from '../browserClientId'
import {findReports,hrefFor,type Hit} from '../reportSearch'
import {EvidenceSearch} from '../components/EvidenceSearch'
import {RunComparison} from './RunComparison'
import {DomainHistory} from './DomainHistory'
import {domainSnapshot} from './domainObservations'
import {SitePreview,loadAssessment,missingVerdict} from './reportAssessment'
import {ReportPictures} from './ReportPictures'
import {SavedFindings,ReportChat,AskReport} from './ReportChat'
import {Infrastructure} from './Infrastructure'
import type {BrowserReport} from './reportTypes'

export function DomainProfile({host,compare}: {host: string;compare: boolean}){
    const [rows,setRows]=useState<Hit[]>([])
    const [offset,setOffset]=useState(0)
    const [next,setNext]=useState<number|null>(null)
    const [selected,setSelected]=useState('')
    const [state,setState]=useState('Loading')
    const [client,setClient]=useState('')
    const [error,setError]=useState(false)
    const [report,setReport]=useState<BrowserReport>()
    const item=rows.find(r=>r.id===selected)||rows[0]
    useEffect(()=>{
        const controller=new AbortController()
        setClient(getOrCreateBrowserClientId())
        setState('Loading')
        findReports({site:host,offset},controller.signal).then(page=>{
            if(controller.signal.aborted)return
            setRows(old=>offset?[...old,...page.runs]:page.runs)
            setNext(page.nextOffset)
            setState('')
        }).catch(()=>{if(!controller.signal.aborted)setState('History unavailable')})
        return ()=>controller.abort()
    },[host,offset])
    useEffect(()=>{
        if(!item||!client)return
        const controller=new AbortController()
        const {signal}=controller
        const params=new URLSearchParams({clientId:client,run:item.id})
        const url=browserApiBase+'/browser/results/'+encodeURIComponent(item.resultId)+'?'+params
        setError(false)
        fetch(url,{signal,cache:'no-store',credentials:'include',redirect:'error'}).then(async r=>{
            if(!r.ok)throw Error()
            const value: BrowserReport=await r.json()
            if(value.runId!==item.id)throw Error()
            if(signal.aborted)return
            setReport(value)
            const updated=await loadAssessment(value,url,item.id,signal).catch(()=>value)
            if(!signal.aborted)setReport(updated)
        }).catch(()=>{if(!signal.aborted)setError(true)})
        return ()=>controller.abort()
    },[item,client])
    const active=report?.runId===item?.id?report:undefined
    const verdict=active?(missingVerdict(active)?active.assessment:active.analystReport?.verdict):item?.verdict
    const rerun='/sandbox?domain='+encodeURIComponent(host)
    return <main className='mx-auto min-h-full max-w-2xl px-4 py-7 text-sm text-ui-text sm:px-6'>
        <header className='mb-6 flex items-center gap-1 text-ui-muted'>
            <Link href='/sandbox' className='mr-auto flex items-center gap-2'><ArrowLeft size={16}/>Sandbox</Link>
            <EvidenceSearch site={host}/><WatchDomain target={host}/>
            <Link href={rerun} title='New run' aria-label='New run' className='p-2'><RotateCw size={16}/></Link>
        </header>
        {active&&<SitePreview report={active}/>}
        <h1 className='text-3xl font-semibold tracking-tight [overflow-wrap:anywhere]'>{host}</h1>
        {item&&<div className='my-3 flex flex-wrap gap-3 text-xs text-ui-muted'>
            <Link className='flex items-center gap-1 hover:underline' href={hrefFor(item)}>
                {new Date(item.startedAt).toLocaleString()}<ArrowUpRight size={13}/>
            </Link>
            {item.vt&&<span>VirusTotal {item.vt}</span>}{item.uq&&<span>urlquery {item.uq}</span>}
        </div>}
        {verdict&&<p className='my-5 leading-6 [overflow-wrap:anywhere]'>{verdict}</p>}
        {error&&<p role='status'>Report unavailable</p>}
        <div className='clear-both py-4'>
            {active&&<ReportChat key={item.id} id={item.id} client={client}>
                <SavedFindings/><AskReport/>
                <RunComparison report={active} expanded={compare}
                    endpoint={browserApiBase+'/browser/results/'+encodeURIComponent(item.resultId)+
                        '?clientId='+encodeURIComponent(client)}/>
                <DomainHistory current={domainSnapshot(active)} history={[]}/>
                <Infrastructure key={item.id} report={active} clientId={client} profile/>
                <ReportPictures report={active}/>
            </ReportChat>}
            {!item&&!state&&<Link href={rerun}>Start a run ↗</Link>}
            {!active&&<ProfileLink value={host}>Intel ↗</ProfileLink>}

        </div>
        {rows.length>0&&<h2 className='mb-2 text-ui-muted'>Runs</h2>}
        {rows.map(row=><button key={row.id} aria-pressed={item.id===row.id} onClick={()=>setSelected(row.id)}
            className='flex w-full flex-wrap justify-between gap-2 rounded-lg p-2 text-left hover:bg-ui-raised aria-pressed:bg-ui-panel'>
            <time>{new Date(row.startedAt).toLocaleString()}</time>
            <span className='text-ui-muted'>{[row.vt&&'VT '+row.vt,row.uq&&'urlquery '+row.uq].filter(Boolean).join(' · ')}</span>
        </button>)}
        {state&&<span role='status' className='text-xs text-ui-muted'>{state}</span>}
        {next!==null&&!state&&<button className='p-2 text-ui-muted' onClick={()=>setOffset(next)}>More runs</button>}
    </main>
}
