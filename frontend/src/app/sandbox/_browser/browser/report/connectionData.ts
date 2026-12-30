import {getDomain} from 'tldts'
import type {BrowserReport} from './reportTypes'
import type {NetworkRequestRow} from './ReportComponents'

export function webHost(url?: string){
    try{
        const parsed=new URL(url||'')
        if(['http:','https:','wss:','ws:'].includes(parsed.protocol))return parsed.hostname.replace(/\.$/,'')
    }catch{ /* Incomplete and local addresses have no remote host. */ }
    return ''
}

const services=new Map([
    ['workers.dev','Shared hosting'],['web.app','Shared hosting'],['onrender.com','Shared hosting'],
    ['azureedge.net','CDN'],['stackpathdns.com','CDN'],['cachefly.net','CDN'],
    ['amazon-adsystem.com','Advertising'],['taboola.com','Advertising'],
    ['mixpanel.com','Analytics'],['amplitude.com','Analytics'],['mouseflow.com','Analytics'],
    ['gcore.com','CDN'],['stackpathcdn.com','CDN'],['kxcdn.com','CDN'],['staticaly.com','CDN'],
    ['b-cdn.net','CDN'],['edgekey.net','CDN'],['edgesuite.net','CDN'],['cloudflareinsights.com','Analytics'],
    ['casalemedia.com','Advertising'],['indexww.com','Advertising'],['openx.com','Advertising'],
    ['adsrvr.org','Advertising'],['yieldmo.com','Advertising'],['seedtag.com','Advertising'],
    ['github.io','Shared hosting'],['pages.dev','Shared hosting'],['vercel.app','Shared hosting'],['netlify.app','Shared hosting'],

    ['bunnycdn.com','CDN'],['jsdelivr.net','CDN'],['unpkg.com','CDN'],
    ['cloudfront.net','CDN'],['fastly.net','CDN'],['akamaized.net','CDN'],['cdn77.org','CDN'],
    ['pubmatic.com','Advertising'],['rubiconproject.com','Advertising'],['openx.net','Advertising'],
    ['criteo.com','Advertising'],['adform.net','Advertising'],['smartadserver.com','Advertising'],
    ['medietall.no','Analytics'],['matomo.cloud','Analytics'],

    ['google-analytics.com','Analytics'],['doubleclick.net','Advertising'],['googlesyndication.com','Advertising'],
    ['hotjar.com','Analytics'],['clarity.ms','Analytics'],['segment.io','Analytics'],['scorecardresearch.com','Analytics'],
    ['adnxs.com','Advertising'],['googletagmanager.com','Tag manager'],['plausible.io','Analytics'],
])
const domain=(host: string)=>getDomain(host,{allowPrivateDomains:true})||host

export function serviceForHost(host: string){
    return services.get(getDomain(host)||host)
}

export function connectionGroups(target: string,requests: NetworkRequestRow[],domains: string[]){
    const root=webHost(target)
    const groups=new Map<string,NetworkRequestRow[]>()
    for(const row of requests){
        const host=webHost(row.url)
        if(!host)continue
        if(!groups.has(host))groups.set(host,[])
        groups.get(host)!.push(row)
    }
    for(const value of domains){
        if(!value || /[/?#@\s]/.test(value))continue
        const host=webHost('https://'+value)
        if(host && !groups.has(host))groups.set(host,[])
    }
    return [...groups].map(([host,rows])=>{
        const site=domain(host)
        const external=!!root && domain(root)!==site
        const service=serviceForHost(host)
        const failed=rows.filter(r=>r.failure || (r.status||0)>=400).length
        const insecure=rows.some(r=>/^(http|ws):/i.test(r.url||''))
        return {host,rows,external,service,failed,insecure}
    }).sort((a,b)=>Number(b.host===root)-Number(a.host===root)||Number(!!b.failed)-Number(!!a.failed)||b.rows.length-a.rows.length||a.host.localeCompare(b.host))
}

type Download=NonNullable<NonNullable<NonNullable<BrowserReport['analystReport']>['networkEvidence']>['downloads']>[number]
export function savedDownloads(report: BrowserReport){
    const files=new Map<string,Download>()
    const snapshots: (Download[] | undefined)[]=[...(report.captures||[])].reverse().filter(c=>c.kind!=='tool').map(c=>c.networkSummary?.downloads)
    snapshots.push(report.analystReport?.networkEvidence?.downloads)
    for(const snapshot of snapshots){
        snapshot?.forEach((file,i)=>{
            const key=file.id || [file.url,file.fileName,file.at,i].join('|')
            const previous=files.get(key)
            if(!previous){
                files.set(key,file)
                return
            }
            if(previous.sha256 && file.sha256 && previous.sha256!==file.sha256)return
            const merged={...file,...previous}
            if(!previous.sha256 && file.sha256)merged.sha256=file.sha256
            if(previous.virusTotal?.status!=='known' && file.virusTotal?.status==='known'){
                merged.virusTotal=file.virusTotal
            }
            files.set(key,merged)
        })
    }
    return [...files.values()]
}

export function fileWarning(file: Download){
    if((file.virusTotal?.flagged||0)>0)return 'VirusTotal detections'
    if(!file.format)return ''
    const ext=file.fileName?.split('.').pop()?.toLowerCase()
    if(ext && ['jpg','jpeg','png','pdf','txt','gif','webp','csv'].includes(ext)){
        const expected=ext==='jpg'?'jpeg':ext
        if(expected!==file.format.toLowerCase())return 'File type differs from extension'
    }
    return ''
}
