import {InvestigationMap} from './InvestigationMap'
import type {relationships,signals} from './infrastructureSignals'
import {useEffect,useState} from 'react'
import {ArrowUpRight,Newspaper} from 'lucide-react'
import {ProfileLink} from '@/components/ti/ProfileLink'
import {mentions} from './reportLinks'

export function ReportMentions({domain,edges,observations}: {
    domain: string;edges: ReturnType<typeof relationships>;observations: ReturnType<typeof signals>
}){
    const [rows,setRows]=useState<ReturnType<typeof mentions>>([])
    const [failed,setFailed]=useState(false)
    useEffect(()=>{
        const controller=new AbortController()
        fetch('/api/ti/search?'+new URLSearchParams({q:domain}),{
            signal:controller.signal,cache:'no-store',redirect:'error',
        }).then(async response=>{
            if(!response.ok)throw Error()
            const data=await response.json()
            if(!controller.signal.aborted)setRows(mentions(data,domain))
        }).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
        return ()=>controller.abort()
    },[domain])
    return <section className='grid gap-2 py-2'>
        <InvestigationMap domain={domain} edges={edges} observations={observations} reports={rows}/>
        <div className='flex items-center gap-1.5'>
            <Newspaper size={14}/><ProfileLink value={domain}>Intel · {domain}</ProfileLink><ArrowUpRight size={12}/>
            {failed&&<span>Reports unavailable</span>}
        </div>
        {rows.map(({title,source,company,actors,campaign})=><div key={source.id} className='grid gap-1 [overflow-wrap:anywhere]'>
            <a href={source.url} target='_blank' rel='noopener noreferrer' className='text-ui-text hover:underline'>{title}</a>
            <div className='flex flex-wrap gap-2'>
                {source.name}
                {campaign&&<a href={source.url} target='_blank' rel='noopener noreferrer' className='hover:underline'>Campaign ↗</a>}
                {company&&<ProfileLink value={company}/>}
                {actors.map(actor=><ProfileLink key={actor} value={actor}/>)}
            </div>
        </div>)}
    </section>
}
