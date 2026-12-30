import type {TiSearchResponse} from '@/utils/ti/search/response'
import {serviceForHost} from './connectionData'
import type {relationships} from './infrastructureSignals'

// Match strength describes the shared item, never attribution.
export function matchStrength(edge: ReturnType<typeof relationships>[number]){
    const service=[...edge.hosts].map(serviceForHost).find(Boolean)
    const labels={
        'Download':['Same file','Strong','Same SHA-256'],
        'Certificate fingerprint':['Same certificate','Strong','Same fingerprint'],
        'Registrant':['Same registrant name','Medium','Names can repeat'],
        'Address history':['Server addresses','Direct','Seen in requests'],
        'TLS metadata':['Similar certificates','Low','Matching dates, subject and issuer'],
        'Nameserver':['Shared DNS','Low','Same nameserver'],
        'Mail provider':['Shared mail service','Low','Same mail server'],
        'IP':[service||'Shared IP','Low',service?'Shared service':'Sites can share a server'],
    }
    return labels[edge.kind]
}

export function mentions(result: TiSearchResponse,domain: string){
    if(!domain||result.query?.toLowerCase()!==domain||!['scraper','live_search'].includes(result.mode))return []
    const rows=[]
    const seen=new Set<string>()
    for(const item of result.recentActivity||[]){
        if(!item.title||item.contradictingSourceIds?.length||
            /reject|contradict|withdraw/i.test(item.reviewState+' '+item.corroborationState))continue
        const text=(item.title+' '+item.detail).toLowerCase()
        const hosts=text.match(/[a-z0-9_-]+(?:\.[a-z0-9_-]+)+/g)||[]
        if(!hosts.some(h=>h===domain||h.endsWith('.'+domain)))continue
        const source=result.sources?.find(s=>item.sourceIds?.includes(s.id)&&s.name&&s.url?.startsWith('https://'))
        if(!source||seen.has(source.id))continue
        seen.add(source.id)
        const actors=new Set<string>()
        for(const link of result.actorRelationships||[]){
            if(!source.captureId||!link.captureIds.includes(source.captureId))continue
            for(const name of [link.from,link.to]){
                if(name.length>=3&&
                    (' '+text.replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+name.toLowerCase()+' '))actors.add(name)
            }
        }
        rows.push({title:item.title,source,actors:[...actors],company:item.victimName,campaign:item.claimType==='campaign'})
        if(rows.length===5)break
    }
    return rows
}
