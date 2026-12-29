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
