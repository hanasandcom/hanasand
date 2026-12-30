import {getDomain} from 'tldts'
import {serviceForHost,webHost} from './connectionData'
import {signals} from './infrastructureSignals'
import type {BrowserReport} from './reportTypes'

const domain=(host: string)=>getDomain(host,{allowPrivateDomains:true})||''
export function footprint(report: BrowserReport,href='',date=''){
    const host=webHost(report.target)
    const root=domain(host)
    const analysis=report.analystReport
    const files=signals(report).filter(s=>s.kind==='Download'&&s.flagged)
    const scripts=new Set((analysis?.scriptArtifacts||[]).flatMap(s=>
        s.sha256&&/^[a-f0-9]{64}$/i.test(s.sha256)?[s.sha256.toLowerCase()]:[]))
    const redirects=new Set((analysis?.networkEvidence?.redirectChain||[]).map(webHost)
        .filter(h=>domain(h)&&domain(h)!==root&&!serviceForHost(h)))
    const providers=(analysis?.providerReports||[]).flatMap(p=>{
        const count=p.vendorFlagged??p.alertCount
        return p.tool&&!p.error&&!/failed|error|pending|skipped/i.test(p.status||'')&&Number.isInteger(count)&&typeof count==='number'&&count>=0?[{name:p.tool,count}]:[]
    })
    const contacts=new Set([analysis?.networkEvidence,...(report.captures||[]).filter(c=>c.kind!=='tool').map(c=>c.networkSummary)]
        .flatMap(s=>(s?.recentRequests||[]).map(r=>webHost(r.url))).filter(h=>h&&!serviceForHost(h)))
    const login=(report.captures||[]).some(c=>c.kind!=='tool'&&webHost(c.url||report.finalUrl||report.target)===host&&
        /<input\b[^>]*\btype\s*=\s*["']?password\b/i.test(c.evidence?.sourceCode||''))
    return {host,root,date,href,files,scripts,redirects,contacts,login,providers}
}
type Site=ReturnType<typeof footprint>
export function matches(current: Site,other: Site){
    const reasons: string[]=[]
    if(!current.root||!other.root||current.root===other.root)return reasons
    const file=current.files.find(f=>other.files.some(o=>o.value===f.value))
    const script=[...current.scripts].find(s=>other.scripts.has(s))
    const redirect=[...current.redirects].find(h=>other.redirects.has(h))
    if(file)reasons.push('Same flagged file · '+file.value)
    if(script&&redirect)reasons.push('Same script · '+script,'Both redirect via '+redirect)
    const brand=other.root.split('.')[0]
    if(current.login&&brand.length>=4&&current.host.split(/[.-]/).includes(brand))
        reasons.push('Possible impersonation · Password field on a different domain using '+brand)
    if(current.contacts.has(other.host))reasons.push('Contacted during this run')
    return reasons
}
