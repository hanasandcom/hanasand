import {useEffect,useState} from 'react'
import Link from 'next/link'
import {investigationDomain} from '@/components/ti/investigation'
import {Activity,ChevronDown,Layers,Bookmark,FolderPlus} from 'lucide-react'
import {browserApiBase} from '../browserSetup'
import {campaigns,riskChanges,type Sample} from './riskHistoryData'

function Source({site}: {site: Sample}){
    const href='/sandbox/'+encodeURIComponent(site.resultId)+'?run='+encodeURIComponent(site.id)
    return <a href={href} className='flex flex-wrap justify-between gap-2 py-1 hover:underline'>
        <span className='text-ui-text [overflow-wrap:anywhere]'>{site.host}</span>
        <time dateTime={site.startedAt}>{new Date(site.startedAt).toLocaleString()}</time>
    </a>
}
function RelatedSite({site,anchor,file}: {site: Sample;anchor: string;file: boolean}){
    const host=investigationDomain(site.host)
    const params=new URLSearchParams({source:'sandbox',draft:'case',investigate:anchor,peer:host,
        signal:file?'file':'script',observed:new Date(site.startedAt).toISOString().slice(0,10)})
    return <div className='flex items-center gap-1 border-t border-ui-border py-1'>
        <div className='min-w-0 flex-1'><Source site={site}/></div>
        {host&&investigationDomain(anchor)&&<>
            <Link prefetch={false} className='p-2 hover:text-ui-text' href={'/watchlists?term='+host+'#watchlist-editor'}
                aria-label={'Watch '+host} title='Watch'><Bookmark size={14}/></Link>
            <Link prefetch={false} className='p-2 hover:text-ui-text' href={'/cases?'+params}
                aria-label={'Add '+host+' to a case'} title='Add to case'><FolderPlus size={14}/></Link>
        </>}
    </div>
}
export function RiskHistory({run,clientId}: {run: string;clientId: string}){
    const [samples,setSamples]=useState<Sample[]>([])
    const [retry,setRetry]=useState(0)
    const [failed,setFailed]=useState(false)
    const [limit,setLimit]=useState(5)
    useEffect(()=>{
        const controller=new AbortController()
        const {signal}=controller
        async function load(){
            const all: Sample[]=[]
            let after=''
            do{
                const response=await fetch(browserApiBase+'/browser/reports/signals',{
                    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({run,clientId,after}),
                    signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),cache:'no-store',credentials:'include',redirect:'error',
                })
                if(!response.ok)throw Error()
                const {runs,next}=await response.json()
                if(signal.aborted)return
                if(!Array.isArray(runs)||next===after)throw Error()
                all.push(...runs)
                after=next
            }while(after)
            if(all[0]?.id===run)setSamples(all)
        }
        void load().catch(()=>{if(!signal.aborted)setFailed(true)})
        return ()=>controller.abort()
    },[clientId,run,retry])
    if(failed)return <button type='button' className='py-2 text-xs text-ui-muted'
        onClick={()=>{setFailed(false);setRetry(v=>v+1)}}>Retry history</button>
    const groups=[...campaigns(samples)]
    const events=riskChanges(samples)
    if(!groups.length&&events.length<2)return null
    return <details className='group/risk border-t border-ui-border text-xs text-ui-muted'>
        <summary className='flex cursor-pointer list-none items-center gap-3 py-3 text-sm text-ui-text [&::-webkit-details-marker]:hidden'>
            <Activity size={16}/>Risk history
            <span className='ml-auto text-xs text-ui-muted'>{groups.length?groups.length+(groups.length===1?' shared signal':' shared signals'):(events.length-1)+(events.length===2?' change':' changes')}</span>
            <ChevronDown size={15} className='group-open/risk:rotate-180'/>
        </summary>
        {groups.length>0&&<h3 className='flex items-center gap-2 py-2 text-ui-text'><Layers size={14}/>Possible campaigns</h3>}
        {groups.map(([reason,hosts])=><details key={reason} className='mb-2 rounded-lg bg-ui-raised p-2'>
            <summary className='cursor-pointer [overflow-wrap:anywhere]'>
                {reason.startsWith('Flagged file')?'Flagged file':'Matching script and redirect'} · {hosts.size} {hosts.size===1?'site':'sites'}
            </summary>
            <p className='my-2 font-mono text-[11px] [overflow-wrap:anywhere]'>{reason.replace('Flagged file · ','SHA-256 · ')}</p>
            {[...hosts.values()].map(site=><RelatedSite key={site.id} site={site} anchor={samples[0].host} file={reason.startsWith('Flagged file')}/>)}
        </details>)}
        {events.slice(0,limit).map(({site,notes})=><div key={site.id} className='mb-3'>
            <Source site={site}/>{notes.join(' · ')}
        </div>)}
        {events.length>limit&&<button type='button' className='mb-3' onClick={()=>setLimit(n=>n+10)}>More changes</button>}
    </details>
}
