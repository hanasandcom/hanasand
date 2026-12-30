'use client'
import {useEffect,useState} from 'react'
import {Clock,Globe2} from 'lucide-react'
import Link from 'next/link'
import {browserApiBase,clientIdStorageKey} from '@/app/sandbox/_browser/browser/browserSetup'
import {fetchPagedBrowserHistory} from '@/app/sandbox/_browser/browser/historyApi'
import {ProviderBadges} from '@/app/sandbox/_browser/browser/components/ProviderBadges'
import {recentTime,type GlobalSite} from '@/app/sandbox/_browser/browser/recentActivity'
import {useSearchData} from '@/components/header/siteSearch/useSearchData'
import {InvestigationLinks} from './InvestigationLinks'
import {indicator,investigationDomain} from './investigation'

type Hit={href: string;date: string;global: boolean;results: GlobalSite['providerResults']}

export function IndicatorPreview({value,close,workspace=false}: {workspace?: boolean;value: string;close: () => void}){
    const term=indicator(value)
    const {cases,watchTerms}=useSearchData(workspace,workspace,'')
    const matches=[...watchTerms,...cases].filter(item=>item.href.startsWith('/')&&!item.href.startsWith('//')&&
        (item.title+' '+item.detail).toLowerCase().split(/[^a-z0-9.:-]+/).includes(term)).slice(0,3)
    const [data,setData]=useState<{term: string;hits: Hit[]}>()
    useEffect(()=>{
        if(!investigationDomain(term))return
        const controller=new AbortController()
        const signal=controller.signal
        const timer=setTimeout(async()=>{
            const id=document.cookie.split('; ').find(c=>c.startsWith(clientIdStorageKey+'='))?.slice(clientIdStorageKey.length+1)
            const personal=id && /^[\w-]+$/.test(id)?fetchPagedBrowserHistory(id,0,signal).catch(()=>null):null
            const global=fetch(browserApiBase+'/browser/global-activity',{signal,credentials:'omit',cache:'no-store'})
                .then(r=>r.ok?r.json():null).catch(()=>null)
            const [history,activity]=await Promise.all([personal,global])
            if(signal.aborted)return
            const hits: Hit[]=(history?.runs||[]).filter(r=>indicator(r.target)===term).slice(0,3).map(r=>({
                href:'/sandbox/'+encodeURIComponent(r.resultId)+'?run='+encodeURIComponent(r.id),date:r.startedAt,global:false,results:r.providerResults,
            }))
            const site: GlobalSite|undefined=Array.isArray(activity?.sites)?activity.sites.find((s: GlobalSite)=>s.host===term.replace(/^www\./,'')):undefined
            if(site)hits.push({href:'/sandbox/report?'+new URLSearchParams({site:site.host,day:site.day}),date:site.startedAt||site.day,global:true,results:site.providerResults})
            setData({term,hits})
        },300)
        return ()=>{clearTimeout(timer);controller.abort()}
    },[term])
    if(!term)return null
    return <section className='min-w-0 border-b border-ui-border p-2'>
        <bdi className='block truncate pl-2 pr-8 text-sm font-medium text-ui-text'>{term}</bdi>
        <InvestigationLinks source='search' value={term} close={close}/>
        {matches.map(item=><Link key={item.id} href={item.href} onClick={close} prefetch={false}
            className='block truncate rounded-lg p-2 text-xs text-ui-muted hover:bg-ui-raised'>{item.id.startsWith('watch:')?'Watchlist':'Case'} · {item.title}</Link>)}
        {data?.term===term && data.hits.map(hit=><Link key={hit.href} href={hit.href} prefetch={false} onClick={close}
            className='flex items-center gap-2 rounded-lg p-2 text-xs text-ui-muted hover:bg-ui-raised'>
            {hit.global?<Globe2 size={14} aria-label='Global'/>:<Clock size={14} aria-label='Personal'/>}
            <span className='mr-auto'>Sandbox</span>{hit.results && <ProviderBadges results={hit.results}/>}{recentTime(hit.date)}
        </Link>)}
    </section>
}
