'use client'
import {CompanyContext} from './CompanyContext'
import {DomainMatches} from './DomainMatches'
import Link from 'next/link'
import {useEffect,useState} from 'react'
import {ChevronDown,Network,History,Bell} from 'lucide-react'
import type {TiSearchResponse} from '@/utils/ti/search'
import type {IncidentFeedItem} from '@/app/incidentFeed'
import {requestIncidents} from '@/app/requestIncidents'
import {actorRows,companyRows,claimMatches,observationDate} from './relationships'
import {ProfileLink} from './ProfileLink'
import {safePublicTiUrl} from '@/app/ti/publicResultUrls'
import {searchView} from '@/utils/ti/relatedSearches'
import {reportDomain} from './investigation'

export function RelatedEvidence({result}: {result: TiSearchResponse}){
    const [open,setOpen]=useState(false)
    const [claims,setClaims]=useState<IncidentFeedItem[]>()
    const [failed,setFailed]=useState(false)
    const query=result.query
    const domain=reportDomain(query)
    const actor=result.queryKind==='actor'||!!result.actorIdentity?.catalogMatched
    const filter=actor?'actor':'company'
    const counterpart=actor?'company':'actor'
    const rows=actor?actorRows(result):companyRows(result)
    const candidates=(result.actionability?.watchlistCandidates||[]).filter(c=>c.value.toLowerCase()!==query.toLowerCase() && ['domain','company'].includes(c.kind))
    const sources=new Map(result.sources.map(source=>[source.id,safePublicTiUrl(source.url)]))
    const activity='/activity?'+new URLSearchParams({[filter]:query})
    useEffect(()=>{
        if(!open)return
        const abort=new AbortController()
        const params=new URLSearchParams({[filter]:query,limit:'20'})
        requestIncidents(params,(url,init)=>fetch(url,{...init,signal:abort.signal})).then(feed=>{
            if(!abort.signal.aborted){
                setClaims(claimMatches(feed.items,query,filter))
                setFailed(feed.status==='unavailable')
            }
        }).catch(()=>{if(!abort.signal.aborted)setFailed(true)})
        return ()=>abort.abort()
    },[open,query,filter])
    if(['limited','loading','unavailable'].includes(searchView(result))||result.actorIdentity?.ambiguous||result.queryKind==='cve'||result.queryKind==='indicator')return null
    return <details className='group/related border-y border-ui-border text-sm' onToggle={e=>setOpen(e.currentTarget.open)}>
        <summary className='flex cursor-pointer list-none items-center gap-2 py-3 [&::-webkit-details-marker]:hidden'>
            <Network size={16}/>{actor?'Actor history and connections':'Related claims and evidence'}
            <ChevronDown className='ml-auto group-open/related:rotate-180' size={15}/>
        </summary>
        {open && <div className='grid gap-2 pb-3 [overflow-wrap:anywhere]'>
            {!actor && <CompanyContext result={result} claims={failed?[]:claims||[]}/>}
            {rows.map((row,i)=><div key={i} className='grid gap-1 sm:grid-cols-[10rem_1fr]'>
                <span className='text-ui-muted'>{row.label}</span>
                <span>{row.term?<ProfileLink value={row.term}>{row.value}</ProfileLink>:row.value}
                    <small className='block text-ui-muted'>
                        {row.sourceId && sources.get(row.sourceId) ? <a target='_blank' rel='noopener noreferrer' className='underline underline-offset-2' href={sources.get(row.sourceId)}>{row.source}</a> : row.source}
                        {row.date && ' · '+row.date}
                    </small>
                </span>
            </div>)}
            {!!candidates.length && <div className='grid gap-1'>
                <span className='text-xs text-ui-muted'>Suggested watchlist links</span>
                {candidates.map(c=><span key={c.kind+c.value} title={c.reason}><ProfileLink value={c.value}/></span>)}
            </div>}
            {failed?<span role='status'>Claim feed unavailable</span>:!claims?<span role='status'>Checking claims…</span>:!actor && claims.length?null:claims.length?
                <div className='grid gap-2'>
                    <span className='text-xs text-ui-muted'>Unverified claims · exact name matches</span>
                    {claims.map(item=><div key={item.id} className='flex flex-wrap items-center gap-2'>
                        <ProfileLink value={item[counterpart]}/>
                        <span className='text-xs text-ui-muted'>{[item.country,item.sourceName,observationDate(item.claimTime)].filter(Boolean).join(' · ')}</span>
                        <Link prefetch={false} className='ml-auto p-1' aria-label={'Watch '+item[counterpart]} href={'/watchlists?term='+encodeURIComponent(item[counterpart])+'#watchlist-editor'}><Bell size={14}/></Link>
                    </div>)}
                </div>:<span className='text-xs text-ui-muted'>No exact matches in the returned claims.</span>}
            <Link className='flex items-center gap-2 text-xs text-ui-muted hover:text-ui-text' prefetch={false} href={activity}><History size={14}/>View activity</Link>
            {domain && <DomainMatches hosts={[domain]}/>}
            {domain && <SavedReports domain={domain}/>}
        </div>}
    </details>
}

function SavedReports({domain}: {domain: string}){
    const [links,setLinks]=useState<Array<{href: string;date: string;labels: string}>>([])
    const [message,setMessage]=useState('My Sandbox runs')
    const [active,setActive]=useState(false)
    useEffect(()=>{
        if(!active){setLinks([]);setMessage('My Sandbox runs');return}
        const controller=new AbortController()
        async function load(){
            const {ensureBrowserIdentitySession}=await import('@/app/sandbox/_browser/browser/browserSession')
            const session=await ensureBrowserIdentitySession()
            if(controller.signal.aborted)return
            if(!session.user?.id){setMessage('Sign in to view saved runs');return}
            const {fetchPagedBrowserHistory}=await import('@/app/sandbox/_browser/browser/historyApi')
            const {getOrCreateBrowserClientId}=await import('@/app/sandbox/_browser/browser/browserClientId')
            const id=getOrCreateBrowserClientId()
            if(id==='browser-storage-unavailable')throw Error()
            const runs=[]
            let offset: number|null=0
            for(let page=0;page<5 && offset!==null;page++){
                const history=await fetchPagedBrowserHistory(id,offset,controller.signal)
                runs.push(...history.runs)
                if(history.nextOffset===null || history.nextOffset<=offset)break
                offset=history.nextOffset
                if(controller.signal.aborted)return
            }
            const matches=runs.filter(r=>reportDomain(r.target)===domain).map(r=>({
                href:'/sandbox/'+encodeURIComponent(r.resultId)+'?run='+encodeURIComponent(r.id),
                date:new Date(r.startedAt).toLocaleString(),
                labels:Object.values(r.providerResults||{}).map(p=>p.label).join(' · ')
            }))
            if(!controller.signal.aborted){
                setLinks(matches)
                setMessage(matches.length?'My Sandbox runs':'No recent runs for this host')
            }
        }
        void load().catch(()=>{if(!controller.signal.aborted)setMessage('History unavailable')})
        return ()=>controller.abort()
    },[active,domain])
    return <details onToggle={event=>setActive(event.currentTarget.open)}>
        <summary className='cursor-pointer py-2 text-xs'>{message}</summary>
        {active && links.map(link=><Link className='block py-1 hover:underline' prefetch={false} key={link.href} href={link.href}>{link.date} {link.labels}</Link>)}
    </details>
}
