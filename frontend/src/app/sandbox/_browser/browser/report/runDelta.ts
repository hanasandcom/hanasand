import {serviceForHost,webHost} from './connectionData'
import type { BrowserReport } from './reportTypes'

function records(report: BrowserReport) {
    const net=report.analystReport?.networkEvidence
    const rows=[...(net?.recentRequests||[]),...(report.captures||[]).filter(c=>c.kind!=='tool').flatMap(c=>c.networkSummary?.recentRequests||[])]
    const hosts=new Set<string>()
    const certs=new Map<string,Set<string>>()
    for(const r of rows){
        try{
            const host=new URL(r.url||'').hostname
            if(!host)continue
            hosts.add(host)
            if(!r.tlsIssuer)continue
            const set=certs.get(host)||new Set<string>()
            set.add([r.tlsIssuer,r.tlsSubject,r.tlsValidFrom,r.tlsValidTo].join('|'))
            certs.set(host,set)
        }catch{continue}
    }
    const route=[report.target,...(net?.redirectChain||[]),report.finalUrl].filter((u): u is string=>!!u).map(u=>u.split(/[?#]/)[0]).filter((u,i,a)=>u!==a[i-1]).join(' → ')
    return {hosts,certs,route}
}
export function runDelta(previous: BrowserReport,current: BrowserReport){
    const a=records(previous), b=records(current)
    const changes: string[]=[]
    if(a.route && b.route && a.route!==b.route)changes.push('Route changed from '+a.route+' to '+b.route)
    if(!a.hosts.size||!b.hosts.size)changes.push('Request records missing for one or both runs.')
    else {
        for(const host of b.hosts){
            if(!a.hosts.has(host))changes.push('New domain · '+host)
            const old=a.certs.get(host)
            if(old && [...(b.certs.get(host)||[])].some(cert=>!old.has(cert)))changes.push('Certificate details changed · '+host)
        }
        for(const host of a.hosts)if(!b.hosts.has(host))changes.push('No longer observed · '+host)
    }
    return changes
}

export function groupedDelta(previous: BrowserReport,current: BrowserReport){
    const old=records(previous),now=records(current)
    const routine: string[]=[],main: string[]=[]
    for(const line of runDelta(previous,current)){
        const host=line.split(' · ')[1]
        const service=host&&serviceForHost(host)
        const keys=(values?: Set<string>)=>new Set([...values||[]].map(s=>s.split('|').slice(0,2).join('|')))
        const a=keys(old.certs.get(host)),b=keys(now.certs.get(host))
        const renewed=[...now.certs.get(host)||[]].every(cert=>{
            const [issuer,subject,,end]=cert.split('|')
            return !!subject&&[...old.certs.get(host)||[]].some(last=>{
                const [oldIssuer,oldSubject,,oldEnd]=last.split('|')
                return issuer===oldIssuer&&subject===oldSubject&&Number(oldEnd)>0&&Number(end)>=Number(oldEnd)
            })
        })
        const renewal=renewed&&line.startsWith('Certificate details changed')&&a.size>0&&a.size===b.size&&[...a].every(v=>b.has(v))
        const rotation=['CDN','Advertising','Analytics','Tag manager'].includes(service||'')&&
            /^(New domain|No longer observed)/.test(line)&&![previous.target,current.target].some(url=>url&&webHost(url)===host)
        if(rotation||renewal)routine.push(line)
        else main.push(line)
    }
    return {main,routine}
}
