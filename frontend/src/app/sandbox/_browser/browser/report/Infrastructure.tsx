import {ProfileLink} from '@/components/ti/ProfileLink'
import {investigationDomain} from '@/components/ti/investigation'
import {useEffect,useState} from 'react'
import {Network,ChevronDown,ShieldAlert} from 'lucide-react'
import {fetchPagedBrowserHistory} from '../historyApi'
import {browserApiBase} from '../browserSetup'
import {signals,relationships} from './infrastructureSignals'
import type {BrowserReport} from './reportTypes'

export function Infrastructure({report,clientId}: {report: BrowserReport;clientId?: string}){
    const [open,setOpen]=useState(false)
    const [history,setHistory]=useState<ReturnType<typeof signals>[]>([])
    const [status,setStatus]=useState('')
    useEffect(()=>{
        if(!open||!clientId)return
        const controller=new AbortController()
        const load=async()=>{
            setStatus('Checking recent runs…')
            const {runs}=await fetchPagedBrowserHistory(clientId,0,controller.signal)
            const batches: ReturnType<typeof signals>[]=[]
            let missed=0
            for(const run of runs.filter(r=>r.id!==report.runId).slice(0,5)){
                if(controller.signal.aborted)return
                const params=new URLSearchParams({clientId,run:run.id})
                try{
                    const response=await fetch(browserApiBase+'/browser/results/'+encodeURIComponent(run.resultId)+'?'+params,{
                        credentials:'include',cache:'no-store',redirect:'error',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(8000)])})
                    if(!response.ok)throw Error()
                    const saved: BrowserReport=await response.json()
                    if(saved.runId!==run.id)throw Error()
                    batches.push(signals(saved))
                }catch{missed++}
            }
            if(controller.signal.aborted)return
            setHistory(batches)
            setStatus(['This run',batches.length && batches.length+' recent',missed && missed+' unavailable'].filter(Boolean).join(' · '))
        }
        void load().catch(()=>{if(!controller.signal.aborted)setStatus('Recent runs unavailable')})
        return ()=>controller.abort()
    },[clientId,report,open])
    const links=open?relationships(signals(report),history):[]
    return <details className='group/map border-t border-ui-border' onToggle={e=>setOpen(e.currentTarget.open)}>
        <summary className='flex cursor-pointer list-none items-center gap-3 py-3 text-sm [&::-webkit-details-marker]:hidden'>
            <Network size={16}/>Related infrastructure<ChevronDown size={15} className='ml-auto group-open/map:rotate-180'/>
        </summary>
        {open && <div className='pb-3 text-xs text-ui-muted'>
            {status}
            {!links.length && !status.includes('…') && <p className='py-2'>No shared indicators found.</p>}
            {links.map(g=><div key={g.kind+g.value} className='my-2 rounded-lg border border-ui-border p-3 [overflow-wrap:anywhere]'>
                <div className='flex items-center gap-2'>{g.flagged && <ShieldAlert size={15}/>}
                    {g.flagged?'Flagged download · SHA-256':g.kind} · {[g.value,...g.networks].join(' · ')}</div>
                <div className='mt-2 border-l border-ui-border pl-3 text-sm text-ui-text'>{[...g.hosts].map(h=><div key={h}>{investigationDomain(h)?<ProfileLink value={h}/>:h}</div>)}</div>
            </div>)}
            {!!links.length && <p>Shared infrastructure alone does not establish common control.</p>}
        </div>}
    </details>
}
