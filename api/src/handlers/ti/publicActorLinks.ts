import type {TiSearchResponse} from '#utils/ti/search.ts'
import {record,records,text,strings,iso,compact} from './publicTiProjections.ts'

export function publicActorLinks(result: TiSearchResponse){
    const sources=records(result.sources).filter(row=>text(row.id))
    const sourceIds=new Set(sources.map(row=>row.id))
    const captures=new Set(sources.flatMap(row=>text(row.captureId)?[row.captureId]:[]))
    const ids=(value: unknown)=>strings(value).filter(id=>sourceIds.has(id))
    const identity=record(result.actorIdentity)
    const ambiguous=identity.ambiguous===true || records(identity.candidates).length > 1
    if(result.queryKind!=='actor'||ambiguous)return {ids,ambiguous}
    const data=record(result.actorIntelligence)
    const evidence=record(data.attributionEvidence)
    const source=sources.find(row=>row.id===evidence.sourceId && (!evidence.captureId || row.captureId===evidence.captureId))
    const attributionEvidence=source && text(source.name) ? compact({
        sourceId:source.id,sourceName:source.name,provenance:text(source.provenance)||source.name,reportDate:iso(source.reportDate),
    }):undefined
    const names=new Set([result.query,...strings(result.aliases)].map(s=>s.trim().toLowerCase()))
    const actorRelationships=records(result.actorRelationships).flatMap(row=>{
        const from=text(row.from),to=text(row.to),relation=text(row.relation)
        const captureIds=strings(row.captureIds).filter(id=>captures.has(id))
        if(!from||!to||!relation||!captureIds.length||row.reviewState!=='confirmed')return []
        if(!names.has(from.toLowerCase())&&!names.has(to.toLowerCase()))return []
        if([from,to,relation].some(v=>v.length>100||!/^\p{L}[\p{L}\p{N} &._()-]*$/u.test(v)))return []
        return [{from,to,relation,captureIds}]
    })
    const model=record(data.businessModel)
    const cooperation=['intermediaryCommunications','revenueShareClaims'].flatMap(kind=>records(model[kind]).flatMap(entry=>{
        const sourceIds=ids(entry.sourceIds)
        if(entry.reviewState!=='confirmed'||entry.corroborationState==='contradicted'||!sourceIds.length)return []
        return [{kind,sourceIds}]
    }))
    return {ids,ambiguous,attributionEvidence,actorRelationships,cooperation}
}
