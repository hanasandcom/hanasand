import type {domainSnapshot} from './domainObservations'
import type {SiteEvent} from './reportTypes'

type Snapshot=ReturnType<typeof domainSnapshot>
export type Observation=Omit<SiteEvent,'kind'> & {kind: SiteEvent['kind']|'Registrant'|'Destination'|'Page title'|'Server';source?: string}

export function timeline(current: Snapshot,history: Snapshot[]){
    const rows: Observation[]=[...current.intelligence?.events||[]]
    const seen=new Set<string>()
    function add(date: string,value: string|undefined,kind: Observation['kind'],source: string,url?: string){
        if(!value?.trim()||!Number.isFinite(Date.parse(date))||Date.parse(date)>Date.now())return
        if(kind==='Registrant'&&/redact|privacy|proxy|withheld|protected|@/i.test(value))return
        const key=[kind==='Registrant'?date.slice(0,10):date,kind,value.trim().toLowerCase()].join('|')
        if(seen.has(key))return
        seen.add(key)
        rows.push({date,value,kind,source,url})
    }
    for(const fact of current.intelligence?.facts||[]){
        if(fact.date&&['WHOIS','RDAP registrant'].includes(fact.source))
            add(fact.date,fact.text,'Registrant',fact.source,fact.url)
    }
    for(const run of [current,...history]){
        if(run.host!==current.host)continue
        for(const r of run.registrations)add(r.observedAt,r.organization||'','Registrant','RDAP')
        if(!Number.isFinite(run.at)||run.at>current.at)continue
        const date=new Date(run.at).toISOString()
        const source=run.href?'Saved run':'This run'
        add(date,run.destination,'Destination',source,run.href)
        add(date,run.title,'Page title',source,run.href)
        add(date,[...new Set(run.addresses.map(a=>a.split(' · ')[0]))].sort().join(', '),'Server',source,run.href)
    }
    return rows
}

export function changes(rows: Observation[]){
    const latest=new Map<string,Observation>()
    const updates: Observation[]=[]
    const conflicts=new Map<string,Set<string>>()
    for(const item of rows){
        if(item?.kind!=='Registrant')continue
        const day=item.date.slice(0,10)
        const set=conflicts.get(day)||new Set<string>()
        set.add(item.value.toLowerCase())
        conflicts.set(day,set)
    }
    for(const item of rows.filter(r=>r&&typeof r.value==='string'&&Number.isFinite(Date.parse(r.date)))
        .sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))){
        const previous=latest.get(item.kind)
        if(item.kind==='Registrant'&&conflicts.get(item.date.slice(0,10))!.size>1){
            latest.delete(item.kind)
            continue
        }
        latest.set(item.kind,item)
        if(!previous||previous.date===item.date||previous.value.trim().toLowerCase()===item.value.trim().toLowerCase())continue
        updates.push({...item,value:previous.value+' → '+item.value})
    }
    return updates.reverse()
}

export function snapshotsByDay(events: Observation[]){
    const days=new Map<string,Map<string,Observation>>()
    const current=new Map<string,Observation>()
    for(const item of events.filter(e=>e&&Number.isFinite(Date.parse(e.date))).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))){
        const day=new Date(item.date).toISOString().slice(0,10)
        current.set(item.kind,item)
        days.set(day,new Map(current))
    }
    return [...days].map(([day,values])=>({day,items:[...values.values()]}))
}
