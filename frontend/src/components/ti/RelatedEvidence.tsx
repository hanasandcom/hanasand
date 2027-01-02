'use client'
import {ExposureAction} from './ExposureAction'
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
    const direct=rows.filter(row=>row.exposure)
    const impersonations=direct.filter(row=>row.exposure==='impersonation').length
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
            {direct.length>0 && <span className='text-xs text-ui-muted'>
                {impersonations?impersonations+' possible impersonation'+(impersonations===1?'':'s'):direct.length+' report'+(direct.length===1?'':'s')}
            </span>}
            <ChevronDown className='ml-auto shrink-0 group-open/related:rotate-180' size={15}/>
        </summary>
        {open && <div className='grid gap-2 pb-3 [overflow-wrap:anywhere]'>
            {!actor && <CompanyContext result={result} claims={failed?[]:claims||[]}/>}
            {rows.map((row,i)=><div key={i} className='grid gap-1 sm:grid-cols-[10rem_1fr]'>
                <span className='text-ui-muted'>{row.label}</span>
                <div className='flex items-center gap-2'>
                    <span>{row.term?<ProfileLink value={row.term}>{row.value}</ProfileLink>:row.value}
                        <small className='block text-ui-muted'>
                            {row.sourceId && sources.get(row.sourceId) ? <a target='_blank' rel='noopener noreferrer' className='underline underline-offset-2' href={sources.get(row.sourceId)}>{row.source||'Source'}</a> : row.source}
                            {row.date && ' · '+row.date}
                        </small>
                    </span>
                    {row.exposure && <ExposureAction company={query} kind={row.exposure} date={row.date}/>}
                </div>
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
            {open && domain && <SavedReports key={domain} domain={domain}/>}
        </div>}
    </details>
}

function SavedReports({domain}: {domain: string}){
    const [links,setLinks]=useState<Array<{href: string;date: string;labels: string}>>([])
    const [message,setMessage]=useState('My Sandbox runs')

    useEffect(()=>{

        const controller=new AbortController()
        async function load(){
            const {ensureBrowserIdentitySession}=await import('@/app/sandbox/_browser/browser/browserSession')
            const session=await ensureBrowserIdentitySession()
            if(controller.signal.aborted)return
            if(!session.user?.id){setMessage('Sign in to view saved runs');return}
            const {findReports,hrefFor}=await import('@/app/sandbox/_browser/browser/reportSearch')
            const {runs}=await findReports({site:domain},controller.signal)
            const matches=runs.slice(0,5).map(r=>({
                href:hrefFor(r),
                date:new Date(r.startedAt).toLocaleString(),
                labels:[r.vt&&'VT '+r.vt,r.uq&&'urlquery '+r.uq].filter(Boolean).join(' · ')
            }))
            if(!controller.signal.aborted){
                setLinks(matches)
                setMessage(matches.length?['Sandbox',matches[0].date,matches[0].labels].filter(Boolean).join(' · '):'No saved runs')
            }
        }
        void load().catch(()=>{if(!controller.signal.aborted)setMessage('History unavailable')})
        return ()=>controller.abort()
    },[domain])
    return <details>
        <summary className='cursor-pointer py-2 text-xs'>{message}</summary>
        {links.map(link=><Link className='block py-1 hover:underline' prefetch={false} key={link.href} href={link.href}>{link.date} {link.labels}</Link>)}
        <Link prefetch={false} href={'/sandbox/site/'+encodeURIComponent(domain)}>Domain profile</Link>
    </details>
}
