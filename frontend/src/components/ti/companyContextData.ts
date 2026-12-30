import type {TiSearchResponse} from '../../utils/ti/search/response'
import type {IncidentFeedItem} from '../../app/incidentFeed'
import {observationDate,profilePath} from './relationships'

function usable(value: string){
    return !!value.trim()&&!/^(unknown|not disclosed.*|unspecified|other|n\/a|global|worldwide|—)$/i.test(value.trim())
}
export function companyContext(result: TiSearchResponse,claims: IncidentFeedItem[]){
    const name=result.query.trim().toLowerCase()
    const regions=new Set<string>()
    const sectors=new Set<string>()
    const actors=new Map<string,IncidentFeedItem[]>()
    const sources=new Set(result.sources.map(s=>s.id))
    for(const item of result.recentActivity){
        if(item.victimName?.trim().toLowerCase()!==name||!item.sourceIds.some(id=>sources.has(id))||
            item.contradictingSourceIds?.length||/withdraw|reject|contradict/i.test(item.reviewState+' '+item.corroborationState))continue
        for(const sector of item.affectedSectors||[])if(usable(sector))sectors.add(sector.trim())
        for(const region of item.countries||[])if(usable(region))regions.add(region.trim())
    }
    for(const claim of claims){
        if(claim.company?.trim().toLowerCase()!==name||!profilePath(claim.actor)||!usable(claim.actor)||/withdraw|reject|contradict/i.test(claim.status))continue
        const key=claim.actor.trim().toLowerCase()
        const items=actors.get(key)||[]
        items.push(claim)
        actors.set(key,items)
    }
    return {regions:[...regions],sectors:[...sectors],actors:[...actors.values()].map(items=>{
        const dates=items.map(item=>observationDate(item.claimTime)).filter(Boolean).sort()
        return {name:items[0].actor,items,first:dates[0],last:dates.at(-1)}
    }).sort((a,b)=>(b.last||'').localeCompare(a.last||''))}
}
