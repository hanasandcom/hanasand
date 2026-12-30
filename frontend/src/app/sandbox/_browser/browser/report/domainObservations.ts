import {getDomain} from 'tldts'
import {webHost} from './connectionData'
import type {BrowserReport} from './reportTypes'

export function domainSnapshot(report: BrowserReport,date?: string,href?: string){
    const host=webHost(report.target)
    const destination=webHost(report.finalUrl)||host
    const addresses=new Set<string>()
    const certificates=new Set<string>()
    const site=report.siteNetwork
    if(site?.ip && webHost(site.url)===destination)addresses.add([site.ip,site.provider,site.country].filter(Boolean).join(' · '))
    const summaries=[...(report.captures||[]).filter(c=>c.kind!=='tool').map(c=>c.networkSummary),report.analystReport?.networkEvidence]
    for(const summary of summaries)for(const r of summary?.recentRequests||[]){
        if(!destination||webHost(r.url)!==destination)continue
        if(r.ip)addresses.add([r.ip,r.asn].filter(Boolean).join(' · '))
        if(r.tlsIssuer && r.tlsSubject){
            const end=r.tlsValidTo && new Date(r.tlsValidTo*1000)
            certificates.add([r.tlsSubject,r.tlsIssuer,end && Number.isFinite(end.getTime())?'expires '+end.toISOString().slice(0,10):''].filter(Boolean).join(' · '))
        }
    }
    const at=Date.parse(date||report.runs?.find(r=>r.id===report.runId)?.startedAt||report.exportedAt||'')
    const context=report.domainContext
    const intelligence=context?.domain===getDomain(host,{allowPrivateDomains:true})&&Array.isArray(context?.facts)?context:undefined
    return {intelligence,registrations:registrationHistory(report,host),host,destination,addresses:[...addresses],certificates:[...certificates],at,href}
}

// Compare user-supplied RDAP snapshots locally. Retain no contacts, handles or raw records.
export function registrantSnapshot(text: string,host: string){
    const doc=JSON.parse(text)
    const domain=getDomain(host,{allowPrivateDomains:true})
    if(!domain||doc?.objectClassName!=='domain'||doc.ldhName?.toLowerCase()!==domain)return null
    const event=doc.events?.find((item: {eventAction: string})=>item.eventAction==='last update of RDAP database')
    const at=Date.parse(event?.eventDate)
    if(!Number.isFinite(at)||at>Date.now())return null
    for(const entity of doc.entities||[]){
        if(!Array.isArray(entity.roles)||!entity.roles.includes('registrant'))continue
        const card=entity.vcardArray?.[1]
        if(!Array.isArray(card))continue
        const value=card.find(row=>row?.[0]==='org')?.[3]
        if(typeof value==='string'&&value.trim()&&value.length<=180&&!/redact|privacy|proxy|withheld|protected|@/i.test(value))
            return {domain,organization:value.trim(),at}
    }
    return null
}

export function registrationHistory(report: BrowserReport,host: string){
    const domain=getDomain(host,{allowPrivateDomains:true})
    const rows=Array.isArray(report.registrations)?report.registrations:[]
    const sorted=rows.filter(r=>r?.domain===domain&&Number.isFinite(Date.parse(r.observedAt))
        &&(r.organization===null||typeof r.organization==='string'))
        .sort((a,b)=>Date.parse(b.observedAt)-Date.parse(a.observedAt))
    return sorted.filter((r,i)=>!i||r.organization!==sorted[i-1].organization)
}
