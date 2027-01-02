import type {IncidentFeedItem} from '../../app/incidentFeed'
import type {TiSearchResponse} from '../../utils/ti/search/response'
import {describesImpersonation,type ExposureKind} from './exposure'
import {investigationTerm,reportDomain} from './investigation'

export function profilePath(value: string) {
    const key=investigationTerm(value)
    return key && !/^(unknown|undisclosed|not disclosed|n\/a)$/i.test(key) ? '/ti/'+encodeURIComponent(key) : ''
}

export function observationDate(value?: string){
    if(!value || !/^\d{4}-\d\d-\d\d/.test(value) || !Number.isFinite(Date.parse(value)))return ''
    return new Date(value).toISOString().slice(0,10)
}

export function claimMatches(items: IncidentFeedItem[],term: string,kind: 'company'|'actor'){
    const seen=new Set<string>()
    return items.filter(item=>{
        if(item[kind].trim().toLowerCase()!==term.trim().toLowerCase() || /rejected|withdrawn|contradicted/i.test(item.status))return false
        const id=JSON.stringify([item.actor.toLowerCase(),item.company.toLowerCase(),item.country,observationDate(item.claimTime)||item.id])
        if(seen.has(id))return false
        seen.add(id)
        return true
    })
}

export function actorRows(result: TiSearchResponse){
    const actor=result.actorIntelligence
    if(result.queryKind!=='actor'||!actor || result.actorIdentity?.ambiguous || result.mode==='seeded' || result.mode==='unavailable')return []
    const sources=new Map(result.sources.map(source=>[source.id,source]))
    const rows: Array<{label: string;value: string;date?: string;source?: string;sourceId?: string;term?: string;exposure?: ExposureKind}>=[]
    const period=[actor.firstSeen,actor.lastSeen].map(observationDate).filter(Boolean).sort()
    if(period.length)rows.push({label:'Reported activity',value:[...new Set(period)].join(' – ')})
    if(result.aliases.length)rows.push({label:'Aliases',value:result.aliases.join(' · ')})
    if(actor.attribution && actor.attributionEvidence?.sourceName)
        rows.push({label:'Reported attribution',value:actor.attribution,sourceId:actor.attributionEvidence.sourceId,source:actor.attributionEvidence.sourceName,date:observationDate(actor.attributionEvidence.reportDate)})
    if(actor.targetSectors?.length)rows.push({label:'Target sectors',value:actor.targetSectors.join(' · ')})
    for(const link of result.actorRelationships||[]){
        const source=result.sources.find(s=>s.captureId && link.captureIds.includes(s.captureId))
        if(!source)continue
        const name=link.to.toLowerCase()===result.query.toLowerCase()?link.from:link.to
        rows.push({label:'Relationship',value:[link.from,link.relation,link.to].join(' '),term:name,sourceId:source.id,source:source.name,date:observationDate(source.reportDate)})
    }
    for(const entry of actor.cooperation||[]){
        const source=entry.sourceIds.map(id=>sources.get(id)).find(Boolean)
        if(source)rows.push({label:'Reported practice',value:entry.kind==='revenueShareClaims'?'Revenue sharing claim':'Intermediary communication',sourceId:source.id,source:source.name,date:observationDate(source.reportDate)})
    }
    const business=actor.businessModel
    for(const entry of [...business?.intermediaryCommunications||[],...business?.revenueShareClaims||[]]){
        if(/reject|contradict/i.test(entry.reviewState+' '+entry.corroborationState))continue
        const source=entry.sourceIds.map(id=>sources.get(id)).find(Boolean)
        if(source)rows.push({label:'Intermediary or revenue claim',value:entry.value,sourceId:source.id,source:source.name,date:observationDate(entry.firstPublishedAt||entry.firstSeenAt)})
    }
    for(const technique of result.ttps){
        const source=technique.sourceIds?.map(id=>sources.get(id)).find(Boolean)
        if(!source || /reject/i.test(technique.reviewState||''))continue
        rows.push({label:technique.attackId||technique.tactic,value:technique.name,sourceId:source.id,source:source.name,date:observationDate(source.reportDate)})
    }
    for(const activity of result.recentActivity){
        const source=activity.sourceIds.map(id=>sources.get(id)).find(Boolean)
        if(!source || activity.contradictingSourceIds?.length || /reject|contradict|withdraw/i.test(activity.reviewState+' '+activity.corroborationState))continue
        const date=observationDate(activity.date)
        if (activity.victimName) rows.push({
            label: 'Reported victim', value: activity.victimName, term: activity.victimName, sourceId: source.id, source: source.name, date,
        })
        if(activity.countries?.length)rows.push({label:'Affected regions',value:activity.countries.join(' · '),sourceId:source.id,source:source.name,date})
    }
    for(const value of new Set([...(actor.infrastructure||[]),...(actor.indicators||[])].map(reportDomain).filter(Boolean)))
        rows.push({label:'Reported domain',value,term:value})
    return rows
}

export function companyRows(result: TiSearchResponse): ReturnType<typeof actorRows>{
    if(result.mode!=='scraper' && result.mode!=='live_search')return []
    const rows: ReturnType<typeof actorRows>=[]
    const sectors=new Set<string>()
    const countries=new Set<string>()
    const name=result.query.trim().toLowerCase()
    const valid=result.recentActivity.filter(item=>!item.contradictingSourceIds?.length &&
        !/reject|contradict|withdraw/i.test(item.reviewState+' '+item.corroborationState) &&
        item.sourceIds.some(id=>result.sources.some(source=>source.id===id)))
    for(const item of valid){
        if(item.victimName?.trim().toLowerCase()!==name)continue
        const source=result.sources.find(s=>item.sourceIds.includes(s.id))
        const impersonation=describesImpersonation(result.query,item.title,item.detail)
        rows.push({
            label:impersonation?'Possible impersonation':item.reviewState==='confirmed'?'Reviewed report':'Name match',
            exposure:impersonation?'impersonation':'report',
            value:item.title,sourceId:source?.id,source:source?.name,
            date:observationDate(item.date)||observationDate(item.firstReportedAt)||observationDate(source?.reportDate),
        })
        for(const country of item.countries||[])if(country.trim()&&!/unknown|not disclosed|global|worldwide/i.test(country))countries.add(country.trim().toLowerCase())
        for(const sector of item.affectedSectors||[])if(sector.trim()&&!/^(unknown|other|unspecified|not disclosed)$/i.test(sector.trim()))sectors.add(sector.trim().toLowerCase())
    }
    rows.sort((a,b)=>(b.date||'').localeCompare(a.date||''))
    for(const item of valid){
        if(item.victimName?.trim().toLowerCase()===name)continue
        const sector=item.affectedSectors?.find(value=>sectors.has(value.trim().toLowerCase()))
        const country=item.countries?.find(value=>countries.has(value.trim().toLowerCase()))
        if(!sector&&!country)continue
        const source=result.sources.find(s=>item.sourceIds.includes(s.id))
        rows.push({label:[sector && 'Sector activity · '+sector,country && 'Regional activity · '+country].filter(Boolean).join(' · '),value:item.title,sourceId:source?.id,source:source?.name,date:observationDate(item.date)})
    }
    return rows
}
