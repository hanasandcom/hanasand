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
    const capture=report.captures?.filter(c=>c.kind!=='tool'&&!c.frameQuality?.looksBlank&&c.image).at(-1)
    return {
        title:capture?.title,image:capture?.image,change:registrantChange(report,host),intelligence,
        registrations:registrationHistory(report,host),host,destination,addresses:[...addresses],certificates:[...certificates],at,href,
    }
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

// Compare public observations only. A change in the recorded name does not prove a sale.
export function registrantChange(report: BrowserReport,host: string){
    const domain=getDomain(host,{allowPrivateDomains:true})
    const facts=report.domainContext?.domain===domain?report.domainContext?.facts:undefined
    const observations=registrationHistory(report,host)
        .map(r=>({name:r.organization,day:r.observedAt.slice(0,10)}))
    for(const f of Array.isArray(facts)?facts:[]){
        if(['WHOIS','RDAP registrant'].includes(f.source)&&typeof f.text==='string'&&f.date)
            observations.push({name:f.text,day:f.date})
    }
    const names=new Map<string,string>()
    for(const {name,day} of observations){
        if(!name||!/^\d{4}-\d\d-\d\d$/.test(day)||!(Date.parse(day)<=Date.now()))continue
        const clean=name.trim().replace(/\s+/g,' ')
        if(!clean)continue
        if(names.has(day)&&names.get(day)?.toLowerCase()!==clean.toLowerCase())return 'Conflicting registrant records on '+day
        names.set(day,clean)
    }
    const dates=[...names.keys()].sort().reverse()
    for(let i=1;i<dates.length;i++){
        const before=names.get(dates[i])!,after=names.get(dates[i-1])!
        if(before.toLowerCase()!==after.toLowerCase())
            return 'Registrant name changed between '+dates[i]+' and '+dates[i-1]+' · '+before+' → '+after
    }
    return ''
}

export function historySignals(context: BrowserReport['domainContext']){
    if(!Array.isArray(context?.events)||!Array.isArray(context.facts))return []
    const pages=context.events.filter(e=>e?.kind==='Homepage'&&Number.isFinite(Date.parse(e.date)))
        .sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))
    const notes: string[]=[]
    const created=context.facts.find(f=>f.source==='RDAP'&&f.text.endsWith('Registry creation date'))?.date
    if(created&&pages[0]&&Date.parse(pages[0].date)<Date.parse(created))
        notes.push(`Archived page from ${pages[0].date.slice(0,10)} predates the registry creation date (${created}).`)
    const names=context.facts.filter(f=>['WHOIS','RDAP registrant'].includes(f.source)&&f.date&&Number.isFinite(Date.parse(f.date)))
        .sort((a,b)=>Date.parse(a.date!)-Date.parse(b.date!))
    for(let i=names.length-1;i>0;i--){
        const before=names[i-1],after=names[i]
        if(before.date===after.date||before.text.trim().toLowerCase()===after.text.trim().toLowerCase())continue
        const within=pages.filter(p=>p.date.slice(0,10)>=before.date!&&p.date.slice(0,10)<=after.date!&&p.value!==context.domain)
        const first=within[0],last=within.at(-1)
        if(first&&last&&first.value!==last.value)
            notes.push(`The homepage title also changed between ${first.date.slice(0,10)} and ${last.date.slice(0,10)}.`)
        break
    }
    return notes
}
