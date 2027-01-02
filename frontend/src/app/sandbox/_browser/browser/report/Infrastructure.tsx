import {RiskHistory} from './RiskHistory'
import {footprint,matches} from './campaign'
import {getDomain} from 'tldts'
import {ReportMentions} from './ReportMentions'
import {reportDomain} from '@/components/ti/investigation'
import {DomainHistory} from './DomainHistory'
import {domainSnapshot} from './domainObservations'
import {EvidenceGraph} from './EvidenceGraph'
import {webHost} from './connectionData'
import {useEffect,useState} from 'react'
import {Network,ChevronDown} from 'lucide-react'
import {fetchPagedBrowserHistory} from '../historyApi'
import {browserApiBase} from '../browserSetup'
import {signals,relationships} from './infrastructureSignals'
import type {BrowserReport} from './reportTypes'

export function Infrastructure({report,clientId,profile}: {profile?: boolean;report: BrowserReport;clientId?: string}){
    const [open,setOpen]=useState(false)
    const [comparison,setComparison]=useState<{report: BrowserReport;clientId: string;sites: ReturnType<typeof footprint>[]}>()
    const [history,setHistory]=useState<ReturnType<typeof signals>[]>([])
    const [snapshots,setSnapshots]=useState<ReturnType<typeof domainSnapshot>[]>([])
    const [status,setStatus]=useState('')
    useEffect(()=>{
        if(!open||!clientId)return
        const controller=new AbortController()
        const load=async()=>{
            setStatus('Checking runs…')
            const {runs}=await fetchPagedBrowserHistory(clientId,0,controller.signal)
            const sites: ReturnType<typeof footprint>[]=[]
            const batches: ReturnType<typeof signals>[]=[]
            const observed: ReturnType<typeof domainSnapshot>[]=[]
            let missed=0
            const host=webHost(report.target)
            const at=domainSnapshot(report).at
            const recent=runs.filter(r=>r.id!==report.runId&&(!Number.isFinite(at)||Date.parse(r.startedAt)<at))
            const related=recent.filter(r=>webHost(r.target)===host).slice(0,5)
            const candidates=[...new Set([...recent.slice(0,5),...related])]
            for(const run of candidates){
                if(controller.signal.aborted)return
                const params=new URLSearchParams({clientId,run:run.id})
                try{
                    const response=await fetch(browserApiBase+'/browser/results/'+encodeURIComponent(run.resultId)+'?'+params,{
                        credentials:'include',cache:'no-store',redirect:'error',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])})
                    if(!response.ok)throw Error()
                    const saved: BrowserReport=await response.json()
                    if(saved.runId!==run.id)throw Error()
                    batches.push(signals(saved))
                    const href='/sandbox/'+encodeURIComponent(run.resultId)+'?run='+encodeURIComponent(run.id)
                    sites.push(footprint(saved,href,run.startedAt))
                    observed.push(domainSnapshot(saved,run.startedAt,href))
                }catch{missed++}
            }
            if(controller.signal.aborted)return
            setComparison({report,clientId,sites})
            setHistory(batches)
            setSnapshots(observed)
            setStatus(['This run',batches.length && batches.length+' recent',missed && missed+' unavailable'].filter(Boolean).join(' · '))
        }
        void load().catch(()=>{if(!controller.signal.aborted)setStatus('Recent runs unavailable')})
        return ()=>controller.abort()
    },[clientId,report,open])
    const domain=getDomain(reportDomain(report.target||''),{allowPrivateDomains:true})
    const current=open?footprint(report):null
    const sites=comparison?.report===report&&comparison.clientId===clientId?comparison.sites:[]
    const rows=current?sites.flatMap(site=>{
        const reasons=matches(current,site)
        if(site.host===current.host){
            for(const provider of current.providers){
                const before=site.providers.find(p=>p.name===provider.name)
                if(before&&before.count!==provider.count)reasons.push(provider.name+' flags · '+before.count+' → '+provider.count)
            }
        }
        return reasons.length?[{site,reasons}]:[]
    }):[]
    const links=open?relationships(signals(report),history):[]
    return <>
        {report.runId&&clientId&&<RiskHistory key={JSON.stringify([report.runId,clientId])} run={report.runId} clientId={clientId}/>}
        <details className='group/map border-t border-ui-border' onToggle={e=>setOpen(e.currentTarget.open)}>
            <summary className='flex cursor-pointer list-none items-center gap-3 py-3 text-sm [&::-webkit-details-marker]:hidden'>
                <Network size={16}/>Connections<ChevronDown size={15} className='ml-auto group-open/map:rotate-180'/>
            </summary>
            {open && <div className='pb-3 text-xs text-ui-muted'>
                {status}
                {rows.map(({site,reasons})=><a href={site.href} key={site.href}
                    className='my-2 block rounded-lg bg-ui-raised p-2 hover:underline [overflow-wrap:anywhere]'>
                    <time className='float-right' dateTime={site.date}>{new Date(site.date).toLocaleDateString()}</time>
                    <strong className='text-ui-text'>{site.host}</strong>
                    <span className='ml-2'>{site.providers.map(p=>p.name+' '+p.count).join(' · ')}</span>
                    {reasons.map(reason=><div key={reason} className='mt-1'>{reason}</div>)}
                </a>)}
                {!rows.length && !links.length && !status.includes('…') && <p className='py-2'>No matches.</p>}
                {!profile&&<DomainHistory current={domainSnapshot(report)} history={snapshots}/>}
                <EvidenceGraph links={links} history={history} snapshots={snapshots}/>
                {domain && <ReportMentions key={domain} domain={domain} edges={links} observations={signals(report)}/> }
            </div>}
        </details>
    </>
}
