import {getDomain} from 'tldts'
import {webHost} from './connectionData'
import type {BrowserReport} from './reportTypes'

type Kind='Registrant'|'Nameserver'|'Mail provider'|'Certificate fingerprint'|'Download'|'TLS metadata'|'IP'|'Address history'
type Signal={kind: Kind;value: string;host: string;flagged: boolean;network?: string}
export function signals(report: BrowserReport){
    const output: Signal[]=[]
    const host=webHost(report.target)
    const context=report.domainContext
    if(context && context.domain===getDomain(host,{allowPrivateDomains:true})){
        const add=(kind: Kind,value: string)=>{
            if(value)output.push({host:context.domain,kind,value,flagged:false})
        }
        for(const f of Array.isArray(context.facts)?context.facts:[]){
            if(['WHOIS','RDAP registrant'].includes(f.source)&&typeof f.text==='string')add('Registrant',f.text.trim().toLowerCase())
        }
        for(const e of Array.isArray(context.events)?context.events:[]){
            if(typeof e.value!=='string')continue
            if(e.kind==='Certificate'&&e.id&&/^[0-9a-f]{64}$/i.test(e.id))add('Certificate fingerprint',e.id)
            if(e.kind==='MX'||e.kind==='NS'||e.kind==='Archived NS')for(const server of e.value.split(', ')){
                const name=server.replace(/^\d+ /,'').toLowerCase()
                if(name.includes('.')&&name!=='.')add(e.kind==='MX'?'Mail provider':'Nameserver',name)
            }
        }
    }
    const summaries=[...(report.captures||[]).filter(c=>c.kind!=='tool').map(c=>c.networkSummary),report.analystReport?.networkEvidence]
    for(const summary of summaries){
        for(const row of summary?.recentRequests||[]){
            const host=webHost(row.url)
            if(!host) continue
            const {ip,tlsSubject,tlsIssuer,tlsValidFrom,tlsValidTo}=row
            if(ip && /^[\da-f:.]+$/i.test(ip) && /[.:]/.test(ip) && !['0.0.0.0','::'].includes(ip))
                output.push({kind:'IP',host,value:ip,network:row.asn,flagged:false})
            if(tlsSubject && tlsIssuer && tlsValidFrom && tlsValidTo)
                output.push({kind:'TLS metadata',host,value:[tlsSubject,tlsIssuer,tlsValidFrom,tlsValidTo].join(' · '),flagged:false})
        }
        for(const file of summary?.downloads||[]){
            const host=webHost(file.url)
            if(host && file.sha256 && /^[a-f0-9]{64}$/i.test(file.sha256))
                output.push({kind:'Download',value:file.sha256.toLowerCase(),host,flagged:(file.virusTotal?.flagged||0)>0})
        }
    }
    return output
}

export function relationships(current: Signal[], history: Signal[][]){
    const groups=new Map<string,{kind: Kind;value: string;hosts: Set<string>;networks: Set<string>;flagged: boolean}>()
    function add(s: Signal,kind: Kind,key: string,member: string,seed: boolean){
        const id=kind+' '+key
        const group=groups.get(id) || (seed?{kind,value:key,hosts:new Set<string>(),networks:new Set<string>(),flagged:false}:null)
        if(!group)return
        group.hosts.add(member)
        if(s.network)group.networks.add(s.network)
        group.flagged ||= s.flagged
        groups.set(id,group)
    }
    for(const batch of [current,...history])for(const s of batch){
        add(s,s.kind,s.value,s.host,batch===current)
        if(s.kind==='IP')add(s,'Address history',s.host,s.value,batch===current)
    }
    const order: Kind[]=['Download','TLS metadata','Address history','IP','Registrant',
        'Certificate fingerprint','Nameserver','Mail provider']
    return [...groups.values()].filter(g=>g.hosts.size>1).sort((a,b)=>Number(b.flagged)-Number(a.flagged)||order.indexOf(a.kind)-order.indexOf(b.kind))
}
